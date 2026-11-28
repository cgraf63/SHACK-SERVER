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
 *   4. SSB: complex band pass 300-2700 Hz above (USB) or below (LSB)
 *      0 Hz (255 taps), the real part is the audio. CW = USB with the
 *      carrier 600 Hz above the offset (done by the caller).
 *   5. AGC: fast attack, slow decay (about 2 s), so CW keying stays.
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
#define DSP_N3 255
#define DSP_AUDIO_RATE 16000.0
#define DSP_OUT_MAX 2048

typedef struct {
    int mode;                   /* 0 off, 1 USB, 2 LSB */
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

    /* AGC */
    double peak;

    int16_t out[DSP_OUT_MAX];
    int outN;
} Demod;

static void demod_set(Demod *d, double fs, double offset, int mode)
{
    int keepMode = mode;
    memset(d, 0, sizeof(*d));
    d->mode = keepMode;
    d->fs = fs;
    d->offset = offset;
    if (!mode || fs <= 0) return;

    d->d1 = (int)lround(fs / 80000.0);
    if (d->d1 < 1) d->d1 = 1;
    double fs1 = fs / d->d1;
    d->d2 = (int)lround(fs1 / DSP_AUDIO_RATE);
    if (d->d2 < 1) d->d2 = 1;
    d->outRate = fs1 / d->d2;

    /* NCO: multiply by exp(-j 2 pi offset t) */
    double w = -2.0 * M_PI * offset / fs;
    d->phRe = 1.0;
    d->phIm = 0.0;
    d->stRe = cos(w);
    d->stIm = sin(w);

    /* CIC gain d1^3, input scaled by 2^15 (NCO) -> back to +-1 */
    d->cicScale = 1.0 / ((double)d->d1 * d->d1 * d->d1 * 32768.0 * 32768.0);

    /* FIR low pass 3.6 kHz at fs1 (Blackman windowed sinc) */
    double fc = 3600.0 / fs1;
    double sum = 0;
    for (int n = 0; n < DSP_N2; n++) {
        double m = n - (DSP_N2 - 1) / 2.0;
        double sinc = m == 0 ? 2 * fc : sin(2 * M_PI * fc * m) / (M_PI * m);
        double win = 0.42 - 0.5 * cos(2 * M_PI * n / (DSP_N2 - 1)) + 0.08 * cos(4 * M_PI * n / (DSP_N2 - 1));
        d->h2[n] = sinc * win;
        sum += d->h2[n];
    }
    for (int n = 0; n < DSP_N2; n++) d->h2[n] /= sum;

    /* SSB: low pass 1200 Hz moved to +-1500 Hz -> 300 ... 2700 Hz */
    double fc3 = 1200.0 / d->outRate;
    double shift = (mode == 2 ? -1.0 : 1.0) * 1500.0 / d->outRate;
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
        demod_audio(d, yRe, yIm);
    }
}

#endif
