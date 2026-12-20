/*
 * SHACK-SERVER - RX audio in the browser (remote pages of the radios)
 *
 * Safari on the iPad / iPhone only plays Web Audio that is started
 * directly in a tap (not later in a network callback), and treats it as
 * "ambient" sound that the silent switch mutes. ShackRxAudio.unlock()
 * is called synchronously in the click handler: audio session
 * "playback", resume(), one silent sample.
 *
 * ShackRxAudio.player() is a complete player for S16_LE mono PCM from
 * /audio: ring buffer (no Array.shift per sample), resampling when the
 * browser runs at another rate than the source (iOS often 44.1 kHz),
 * latency limit, resume after the page was in the background.
 */
(() => {

    function newContext(rate) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        try {
            return new Ctx({ sampleRate: rate });
        }
        catch {
            return new Ctx();          // older Safari: no sampleRate option
        }
    }

    /* call synchronously in the tap / click handler */
    function unlock(ctx) {
        try {
            if (navigator.audioSession) navigator.audioSession.type = "playback";
        }
        catch { /* not supported */ }
        if (!ctx) return;
        try {
            if (ctx.state !== "running") ctx.resume();
            const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.connect(ctx.destination);
            source.start(0);
        }
        catch { /* ignore */ }
    }

    function player(options = {}) {

        const sourceRate = options.sourceRate || 48000;
        const ring = new Float32Array(sourceRate * 2);
        let read = 0;
        let write = 0;
        let odd = null;
        let ctx = null;
        let node = null;
        let gain = null;
        let frac = 0;
        let lastData = 0;
        let peak = 0;                   // incoming level (decays), for the diagnosis
        let volume = options.volume ?? 1;

        const available = () => (write - read + ring.length) % ring.length;

        function push(buffer) {
            const bytes = new Uint8Array(buffer);
            let i = 0;
            peak *= 0.9;
            const put = v => {
                const x = (v < 0x8000 ? v : v - 0x10000) / 32768;
                if (x > peak) peak = x;
                else if (-x > peak) peak = -x;
                ring[write] = x;
                write = (write + 1) % ring.length;
                if (write === read) read = (read + 1) % ring.length;
            };
            if (odd !== null && bytes.length) {
                put(odd | (bytes[0] << 8));
                odd = null;
                i = 1;
            }
            for (; i + 1 < bytes.length; i += 2) put(bytes[i] | (bytes[i + 1] << 8));
            if (i < bytes.length) odd = bytes[i];
            /* latency limit ~0.4 s: drop the oldest */
            const max = Math.round(sourceRate * 0.4);
            const have = available();
            if (have > max) read = (read + have - max) % ring.length;
            lastData = Date.now();
        }

        /* in the click handler (synchronously) */
        function start() {
            if (ctx) return true;
            ctx = newContext(sourceRate);
            if (!ctx) return false;
            unlock(ctx);
            gain = ctx.createGain();
            gain.gain.value = volume;
            node = ctx.createScriptProcessor(4096, 0, 1);
            node.onaudioprocess = event => {
                const out = event.outputBuffer.getChannelData(0);
                const step = sourceRate / ctx.sampleRate;      // 1 when the rates match
                for (let i = 0; i < out.length; i++) {
                    if (available() < 2) {
                        out[i] = 0;
                        continue;
                    }
                    const a = ring[read];
                    const b = ring[(read + 1) % ring.length];
                    out[i] = a + (b - a) * frac;
                    frac += step;
                    while (frac >= 1) {
                        frac -= 1;
                        read = (read + 1) % ring.length;
                    }
                }
            };
            node.connect(gain).connect(ctx.destination);
            document.addEventListener("visibilitychange", onVisible);
            return true;
        }

        function onVisible() {
            if (!document.hidden && ctx && ctx.state !== "running") ctx.resume().catch(() => undefined);
        }

        function stop() {
            document.removeEventListener("visibilitychange", onVisible);
            try { node?.disconnect(); } catch { /* ignore */ }
            if (node) node.onaudioprocess = null;
            ctx?.close().catch(() => undefined);
            ctx = node = gain = null;
            read = write = 0;
            odd = null;
            frac = 0;
        }

        function setVolume(value) {
            volume = value;
            if (gain) gain.gain.value = value;
        }

        return {
            start,
            stop,
            push,
            setVolume,
            get running() { return !!ctx; },
            get contextState() { return ctx ? ctx.state : "closed"; },
            get contextRate() { return ctx ? ctx.sampleRate : 0; },
            get lastData() { return lastData; },
            /* peak of the incoming audio, dBFS (-120 = silence) */
            get levelDb() { return peak > 1e-6 ? Math.round(20 * Math.log10(peak)) : -120; }
        };
    }

    window.ShackRxAudio = { unlock, player, newContext };
})();
