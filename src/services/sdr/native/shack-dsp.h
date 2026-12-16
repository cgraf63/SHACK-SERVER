/*
 * shack-dsp.h - audio demodulator for shack-sdr (DX Hunter, listening).
 *
 * IQ (int16, fs = 2 MHz or other) -> one channel of audio, 16 kHz int16
 * (the rate the CW decoder works with):
 *
 *   1. NCO: the wanted frequency (offset from the centre) to 0 Hz
 *   2. CIC filter, 3rd order, decimation d1 (fs -> ~80 kHz), integer
 *      arithmetic (exact, no drift); aliases near multiples of 80 kHz
 *      are attenuated by ~75 dB
 *   3. FIR low pass 3.6 kHz (Blackman, 63 taps), decimation d2 (-> 16 kHz)
 *   4. SSB: complex band pass lo..hi Hz (default 300-2700) above (USB)
 *      or below (LSB) 0 Hz (511 taps, ~170 Hz transition), the real
 *      part is the audio. CW = USB with the carrier one pitch below the
 *      signal (done by the caller) and a narrow band pass around the
 *      pitch (e.g. 350-850 Hz).
 *   5. AGC: fast attack, slow decay (about 2 s), so CW keying stays.
 *
 * FM (2 m / 70 cm, narrow band): step 3 with the channel filter
 * (bandwidth / 2) and decimation 2 only (~40 kHz), then the
 * discriminator (phase difference), audio low pass 3.5 kHz,
 * decimation 2 (-> ~20 kHz), de-emphasis 750 us, noise squelch (the
 * discriminator noise above the voice: high without a carrier).
 * AM (air band, broadcast): symmetric low pass +-bandwidth/2 instead of
 * the SSB filter, envelope |z|, divided by the carrier (slow average):
 * the level follows the modulation, not the signal strength.
 * Repeaters: high pass 300 Hz (the subtone 67-254 Hz is not heard),
 * CTCSS detection (6th order low pass 270 Hz, ~1 kHz, Goertzel over the
 * 50 standard tones, 0.6 s window, every 0.1 s) and tone squelch (audio
 * only while the wanted tone is there).
 *
 * No allocation in the sample path. Not thread safe: demod_set() and
 * demod_process() are called with the config mutex held.
 */
#ifndef SHACK_DSP_H
#define SHACK_DSP_H

#include <math.h>
#include <stdint.h>
#include <string.h>

#define DSP_N2 63
#define DSP_N3 511
#define DSP_AUDIO_RATE 16000.0
#define DSP_OUT_MAX 4096
#define DSP_N4 63
#define DSP_CT_N 1200                /* CTCSS ring, 0.6 s at up to 2 kHz */

static const double CTCSS_TONES[] = {
    67.0, 69.3, 71.9, 74.4, 77.0, 79.7, 82.5, 85.4, 88.5, 91.5, 94.8, 97.4,
    100.0, 103.5, 107.2, 110.9, 114.8, 118.8, 123.0, 127.3, 131.8, 136.5,
    141.3, 146.2, 151.4, 156.7, 159.8, 162.2, 165.5, 167.9, 171.3, 173.8,
    177.3, 179.9, 183.5, 186.2, 189.9, 192.8, 196.6, 199.5, 203.5, 206.5,
    210.7, 218.1, 225.7, 229.1, 233.6, 241.8, 250.3, 254.1
};
#define CTCSS_COUNT ((int)(sizeof(CTCSS_TONES) / sizeof(CTCSS_TONES[0])))

/* biquad (direct form I) */
typedef struct { double b0, b1, b2, a1, a2, x1, x2, y1, y2; } Biquad;

static void biquad_set(Biquad *q, double fc, double fs, double qf, int high)
{
    double w = 2 * M_PI * fc / fs, c = cos(w), al = sin(w) / (2 * qf), a0 = 1 + al;
    memset(q, 0, sizeof(*q));
    if (high) { q->b0 = (1 + c) / 2 / a0; q->b1 = -(1 + c) / a0; }
    else { q->b0 = (1 - c) / 2 / a0; q->b1 = (1 - c) / a0; }
    q->b2 = q->b0;
    q->a1 = -2 * c / a0;
    q->a2 = (1 - al) / a0;
}

static double biquad(Biquad *q, double x)
{
    double y = q->b0 * x + q->b1 * q->x1 + q->b2 * q->x2 - q->a1 * q->y1 - q->a2 * q->y2;
    q->x2 = q->x1; q->x1 = x; q->y2 = q->y1; q->y1 = y;
    return y;
}

typedef struct {
    int mode;                   /* 0 off, 1 USB, 2 LSB, 3 CW (= USB, narrow), 4 FM, 5 AM */
    double carrier;             /* AM: carrier level (slow average of |z|) */
    double lo, hi;              /* audio pass band, Hz */
    double fs;
    double offset;
    int d1;
    int d2;
    double outRate;

    /* NCO */
    double phRe, phIm, stRe, stIm;
    int phCount;

    /* CIC (3rd order, I and Q) */
    int64_t i1[2], i2[2], i3[2];
    int64_t c1[2], c2[2], c3[2];
    int cicCount;
    double cicScale;

    /* FIR low pass, decimation d2 */
    double h2[DSP_N2];
    double b2Re[DSP_N2 * 2], b2Im[DSP_N2 * 2];
    int p2;
    int dec2;

    /* SSB band pass (complex) */
    double h3Re[DSP_N3], h3Im[DSP_N3];
    double b3Re[DSP_N3 * 2], b3Im[DSP_N3 * 2];
    int p3;

    /* FM */
    double fmPrevRe, fmPrevIm, fmPrevA;
    double h4[DSP_N4];
    double b4[DSP_N4 * 2];
    int p4;
    int dec4;
    double deemph, deemphA;
    double sqNoise;
    int squelch;                /* 0 open, 1 noise squelch on */
    Biquad hpf[2];              /* 300 Hz, 4th order: no subtone in the audio */
    Biquad ctLp[3];             /* 270 Hz, 6th order: CTCSS band */
    int ctDec, ctDecN;
    double ctRate;
    double ctBuf[DSP_CT_N];
    int ctLen, ctPos, ctHop;
    int ctTone;                 /* detected tone, 0.1 Hz (0 = none) */
    int ctCandidate, ctSeen, ctMiss;
    int ctChanged;              /* set when ctTone changed (the caller reports it) */
    int ctWant;                 /* tone squelch: wanted tone, 0.1 Hz (0 = off) */
    int sqOpen;
    double fade;

    /* AGC */
    double peak;

    int16_t out[DSP_OUT_MAX];
    int outN;
} Demod;

/* NCO only: another frequency, filters and AGC keep running (no click) */
static void demod_tune(Demod *d, double offset)
{
    double w = -2.0 * M_PI * offset / d->fs;
    d->offset = offset;
    d->stRe = cos(w);
    d->stIm = sin(w);
}

static void demod_set(Demod *d, double fs, double offset, int mode, double lo, double hi)
{
    memset(d, 0, sizeof(*d));
    if (mode == 4) {
        /* FM: lo = squelch on / off, hi = channel bandwidth (Hz) */
        d->squelch = lo > 0;
        hi = hi >= 6000 && hi <= 30000 ? hi : 12500;
        lo = 0;
    }
    else if (mode == 5) {
        /* AM: hi = bandwidth (Hz), the pass band is +-hi/2 around the carrier */
        double bw = hi >= 2000 && hi <= 10000 ? hi : 6000;
        lo = -bw / 2;
        hi = bw / 2;
    }
    else if (!(lo >= 0 && hi > lo + 50 && hi <= 3800)) {
        lo = 300;
        hi = 2700;
    }
    d->mode = mode;
    d->fs = fs;
    d->offset = offset;
    d->lo = lo;
    d->hi = hi;
    if (!mode || fs <= 0) return;

    d->d1 = (int)lround(fs / 80000.0);
    if (d->d1 < 1) d->d1 = 1;
    double fs1 = fs / d->d1;
    d->d2 = mode == 4 ? 2 : (int)lround(fs1 / DSP_AUDIO_RATE);
    if (d->d2 < 1) d->d2 = 1;
    d->outRate = mode == 4 ? fs1 / d->d2 / 2.0 : fs1 / d->d2;

    /* NCO: multiply by exp(-j 2 pi offset t) */
    double w = -2.0 * M_PI * offset / fs;
    d->phRe = 1.0;
    d->phIm = 0.0;
    d->stRe = cos(w);
    d->stIm = sin(w);

    /* CIC gain d1^3, input scaled by 2^15 (NCO) -> back to +-1 */
    d->cicScale = 1.0 / ((double)d->d1 * d->d1 * d->d1 * 32768.0 * 32768.0);

    /* FIR low pass 3.6 kHz at fs1 (Blackman windowed sinc); FM: the channel */
    double fc = (mode == 4 ? hi / 2.0 : mode == 5 ? fmax(3600.0, hi + 300.0) : 3600.0) / fs1;
    double sum = 0;
    for (int n = 0; n < DSP_N2; n++) {
        double m = n - (DSP_N2 - 1) / 2.0;
        double sinc = m == 0 ? 2 * fc : sin(2 * M_PI * fc * m) / (M_PI * m);
        double win = 0.42 - 0.5 * cos(2 * M_PI * n / (DSP_N2 - 1)) + 0.08 * cos(4 * M_PI * n / (DSP_N2 - 1));
        d->h2[n] = sinc * win;
        sum += d->h2[n];
    }
    for (int n = 0; n < DSP_N2; n++) d->h2[n] /= sum;

    /* SSB / CW: low pass (hi-lo)/2 moved to +-(lo+hi)/2 -> lo ... hi */
    double fc3 = (hi - lo) / 2.0 / d->outRate;
    double shift = (mode == 2 ? -1.0 : 1.0) * (lo + hi) / 2.0 / d->outRate;
    sum = 0;
    double lp[DSP_N3];
    for (int n = 0; n < DSP_N3; n++) {
        double m = n - (DSP_N3 - 1) / 2.0;
        double sinc = m == 0 ? 2 * fc3 : sin(2 * M_PI * fc3 * m) / (M_PI * m);
        double win = 0.42 - 0.5 * cos(2 * M_PI * n / (DSP_N3 - 1)) + 0.08 * cos(4 * M_PI * n / (DSP_N3 - 1));
        lp[n] = sinc * win;
        sum += lp[n];
    }
    for (int n = 0; n < DSP_N3; n++) {
        double m = n - (DSP_N3 - 1) / 2.0;
        d->h3Re[n] = lp[n] / sum * cos(2 * M_PI * shift * m);
        d->h3Im[n] = lp[n] / sum * sin(2 * M_PI * shift * m);
    }

    d->peak = 1e-4;

    if (mode == 4) {
        /* audio low pass 3.5 kHz at the discriminator rate (2 x outRate) */
        double fa = 3500.0 / (2.0 * d->outRate);
        sum = 0;
        for (int n = 0; n < DSP_N4; n++) {
            double m = n - (DSP_N4 - 1) / 2.0;
            double sinc = m == 0 ? 2 * fa : sin(2 * M_PI * fa * m) / (M_PI * m);
            double win = 0.42 - 0.5 * cos(2 * M_PI * n / (DSP_N4 - 1)) + 0.08 * cos(4 * M_PI * n / (DSP_N4 - 1));
            d->h4[n] = sinc * win;
            sum += d->h4[n];
        }
        for (int n = 0; n < DSP_N4; n++) d->h4[n] /= sum;
        d->deemphA = 1.0 - exp(-1.0 / (d->outRate * 750e-6));
        d->sqNoise = 10;

        /* Butterworth Q values: 4th order 0.541 / 1.307, 6th 0.518 / 0.707 / 1.932 */
        biquad_set(&d->hpf[0], 300, d->outRate, 0.5412, 1);
        biquad_set(&d->hpf[1], 300, d->outRate, 1.3066, 1);
        biquad_set(&d->ctLp[0], 270, d->outRate, 0.5176, 0);
        biquad_set(&d->ctLp[1], 270, d->outRate, 0.7071, 0);
        biquad_set(&d->ctLp[2], 270, d->outRate, 1.9319, 0);
        d->ctDecN = (int)lround(d->outRate / 1000.0);
        if (d->ctDecN < 1) d->ctDecN = 1;
        d->ctRate = d->outRate / d->ctDecN;
        d->ctLen = (int)lround(d->ctRate * 0.6);
        if (d->ctLen > DSP_CT_N) d->ctLen = DSP_CT_N;
    }
}

/* CTCSS: which standard tone is in the ring (0.1 Hz, 0 = none) */
static int ctcss_detect(Demod *d)
{
    int n = d->ctLen;
    double energy = 0;
    for (int i = 0; i < n; i++) energy += d->ctBuf[i] * d->ctBuf[i];
    if (energy <= 1e-12) return 0;
    double best = 0, second = 0;
    int bestI = -1;
    for (int t = 0; t < CTCSS_COUNT; t++) {
        double w = 2 * M_PI * CTCSS_TONES[t] / d->ctRate, coef = 2 * cos(w), s1 = 0, s2 = 0;
        /* oldest sample first */
        for (int i = 0; i < n; i++) {
            double s0 = d->ctBuf[(d->ctPos + i) % n] + coef * s1 - s2;
            s2 = s1;
            s1 = s0;
        }
        double p = s1 * s1 + s2 * s2 - coef * s1 * s2;
        if (p > best) { second = best; best = p; bestI = t; }
        else if (p > second) second = p;
    }
    /* share of the band energy in the best tone (1 = a pure tone) */
    double share = best / (energy * n / 2.0);
    if (bestI < 0 || share < 0.4 || best < second * 4) return 0;
    return (int)lround(CTCSS_TONES[bestI] * 10);
}

static void ctcss_feed(Demod *d, double a)
{
    double x = a;
    for (int i = 0; i < 3; i++) x = biquad(&d->ctLp[i], x);
    if (++d->ctDec < d->ctDecN) return;
    d->ctDec = 0;
    d->ctBuf[d->ctPos] = x;
    d->ctPos = (d->ctPos + 1) % d->ctLen;
    if (++d->ctHop < (int)(d->ctRate / 10)) return;
    d->ctHop = 0;

    int tone = d->sqOpen ? ctcss_detect(d) : 0;
    /* stable: the same tone twice in a row, gone after 3 misses */
    if (tone && tone == d->ctCandidate) d->ctSeen++;
    else { d->ctCandidate = tone; d->ctSeen = tone ? 1 : 0; }
    if (tone && d->ctSeen >= 2 && tone != d->ctTone) {
        d->ctTone = tone;
        d->ctMiss = 0;
        d->ctChanged = 1;
    }
    else if (d->ctTone && tone != d->ctTone) {
        if (++d->ctMiss >= 3) {
            d->ctTone = 0;
            d->ctMiss = 0;
            d->ctChanged = 1;
        }
    }
    else d->ctMiss = 0;
}

/* FM: one complex sample at 2 x outRate -> audio at outRate */
static void demod_fm(Demod *d, double re, double im)
{
    double dRe = re * d->fmPrevRe + im * d->fmPrevIm;
    double dIm = im * d->fmPrevRe - re * d->fmPrevIm;
    d->fmPrevRe = re;
    d->fmPrevIm = im;
    double a = (dRe == 0 && dIm == 0) ? 0 : atan2(dIm, dRe);

    /* noise squelch: the sample-to-sample change of the discriminator
       (about 0.7 on noise alone, below 0.1 with a usable carrier) */
    double hp = a - d->fmPrevA;
    d->fmPrevA = a;
    d->sqNoise += (hp * hp - d->sqNoise) * 0.002;
    if (d->sqOpen && d->sqNoise > 0.45) d->sqOpen = 0;
    else if (!d->sqOpen && d->sqNoise < 0.3) d->sqOpen = 1;

    d->b4[d->p4] = d->b4[d->p4 + DSP_N4] = a;
    d->p4 = (d->p4 + 1) % DSP_N4;
    if (++d->dec4 < 2) return;
    d->dec4 = 0;

    double y = 0;
    const double *b = d->b4 + d->p4;
    for (int n = 0; n < DSP_N4; n++) y += b[n] * d->h4[n];

    ctcss_feed(d, y);

    /* de-emphasis 750 us (1 pole), then the level: 3 kHz deviation at 1 kHz ~ 0.35 */
    d->deemph += (y - d->deemph) * d->deemphA;
    double v = d->deemph * 2.6;
    v = biquad(&d->hpf[1], biquad(&d->hpf[0], v));      /* no subtone */

    /* squelch (noise, tone): fade in / out over ~10 ms (no click) */
    int open = (!d->squelch || d->sqOpen) && (!d->ctWant || d->ctTone == d->ctWant);
    double target = open ? 1.0 : 0.0;
    d->fade += (target - d->fade) * (5.0 / d->outRate * 20.0);
    v *= d->fade;
    if (v > 1) v = 1;
    if (v < -1) v = -1;
    if (d->outN < DSP_OUT_MAX) d->out[d->outN++] = (int16_t)lrint(v * 32767.0);
}

/* one complex sample at the output rate -> audio */
static void demod_audio(Demod *d, double re, double im)
{
    d->b3Re[d->p3] = d->b3Re[d->p3 + DSP_N3] = re;
    d->b3Im[d->p3] = d->b3Im[d->p3 + DSP_N3] = im;
    d->p3 = (d->p3 + 1) % DSP_N3;

    /* real part of the complex convolution (newest sample last) */
    double y = 0;
    const double *bRe = d->b3Re + d->p3;
    const double *bIm = d->b3Im + d->p3;
    if (d->mode == 5) {
        /* AM: envelope of the filtered signal, relative to the carrier */
        double yIm = 0;
        for (int n = 0; n < DSP_N3; n++) {
            double h = d->h3Re[DSP_N3 - 1 - n];         /* symmetric, no shift */
            y += bRe[n] * h;
            yIm += bIm[n] * h;
        }
        double m = sqrt(y * y + yIm * yIm);
        if (d->carrier <= 0) d->carrier = m;
        d->carrier += (m - d->carrier) * (1.0 / (0.3 * d->outRate));
        double v = d->carrier > 1e-9 ? (m - d->carrier) / d->carrier * 0.45 : 0;
        if (v > 1) v = 1;
        if (v < -1) v = -1;
        if (d->outN < DSP_OUT_MAX) d->out[d->outN++] = (int16_t)lrint(v * 32767.0);
        return;
    }
    for (int n = 0; n < DSP_N3; n++) {
        y += bRe[n] * d->h3Re[DSP_N3 - 1 - n] - bIm[n] * d->h3Im[DSP_N3 - 1 - n];
    }

    /* AGC: attack at once, decay ~2 s */
    double a = fabs(y);
    if (a > d->peak) d->peak = a;
    else d->peak = d->peak * (1.0 - 1.0 / (2.0 * d->outRate)) + 1e-9;
    double v = y / d->peak * 0.35;
    if (v > 1) v = 1;
    if (v < -1) v = -1;

    if (d->outN < DSP_OUT_MAX) d->out[d->outN++] = (int16_t)lrint(v * 32767.0);
}

/* IQ block from the SDR */
static void demod_process(Demod *d, const short *xi, const short *xq, unsigned int count)
{
    if (!d->mode) return;

    for (unsigned int k = 0; k < count; k++) {

        /* NCO (renormalised every 4096 samples) */
        double re = xi[k] * d->phRe - xq[k] * d->phIm;
        double im = xi[k] * d->phIm + xq[k] * d->phRe;
        double nRe = d->phRe * d->stRe - d->phIm * d->stIm;
        d->phIm = d->phRe * d->stIm + d->phIm * d->stRe;
        d->phRe = nRe;
        if (++d->phCount >= 4096) {
            double mag = sqrt(d->phRe * d->phRe + d->phIm * d->phIm);
            d->phRe /= mag;
            d->phIm /= mag;
            d->phCount = 0;
        }

        /* CIC integrators (int64, wrap-around is fine for CIC) */
        int64_t in[2] = { (int64_t)lrint(re * 32768.0), (int64_t)lrint(im * 32768.0) };
        for (int c = 0; c < 2; c++) {
            d->i1[c] += in[c];
            d->i2[c] += d->i1[c];
            d->i3[c] += d->i2[c];
        }

        if (++d->cicCount < d->d1) continue;
        d->cicCount = 0;

        double o[2];
        for (int c = 0; c < 2; c++) {
            int64_t s0 = d->i3[c];
            int64_t s1 = s0 - d->c1[c]; d->c1[c] = s0;
            int64_t s2 = s1 - d->c2[c]; d->c2[c] = s1;
            int64_t s3 = s2 - d->c3[c]; d->c3[c] = s2;
            o[c] = (double)s3 * d->cicScale;
        }

        /* FIR low pass + decimation d2 */
        d->b2Re[d->p2] = d->b2Re[d->p2 + DSP_N2] = o[0];
        d->b2Im[d->p2] = d->b2Im[d->p2 + DSP_N2] = o[1];
        d->p2 = (d->p2 + 1) % DSP_N2;
        if (++d->dec2 < d->d2) continue;
        d->dec2 = 0;

        double yRe = 0, yIm = 0;
        const double *bRe = d->b2Re + d->p2;
        const double *bIm = d->b2Im + d->p2;
        for (int n = 0; n < DSP_N2; n++) {
            yRe += bRe[n] * d->h2[n];
            yIm += bIm[n] * d->h2[n];
        }
        if (d->mode == 4) demod_fm(d, yRe, yIm);
        else demod_audio(d, yRe, yIm);
    }
}

#endif
