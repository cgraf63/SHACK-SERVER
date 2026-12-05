import { Router } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const router = Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

router.get('/', (_req, res) => {
    res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});


router.get('/qso-log', (_req, res) => {
    res.sendFile(
        path.join(
            __dirname,
            '..',
            'public',
            'qso-log.html'
        )
    );
});



/* Mobile app (PWA) */
router.get('/m', (_req, res) => {
    res.sendFile(
        path.join(
            __dirname,
            '..',
            'public',
            'm.html'
        )
    );
});

router.get('/dxcc', (_req, res) => {
    res.sendFile(
        path.join(
            __dirname,
            '..',
            'public',
            'dxcc.html'
        )
    );
});

router.get('/dxpeditions', (_req, res) => {
    res.sendFile(
        path.join(
            __dirname,
            '..',
            'public',
            'dxpeditions.html'
        )
    );
});

router.get('/network', (_req, res) => {
    res.sendFile(
        path.join(
            __dirname,
            '..',
            'public',
            'network.html'
        )
    );
});

router.get('/diagnostics', (_req, res) => {
    res.sendFile(
        path.join(
            __dirname,
            '..',
            'public',
            'diagnostics.html'
        )
    );
});


/* Setup assistant (first start, Settings → Setup assistant) */
router.get('/setup', (_req, res) => {
    res.sendFile(
        path.join(
            __dirname,
            '..',
            'public',
            'setup.html'
        )
    );
});


router.get('/ftx1', (_req, res) => {
    res.sendFile(
        path.join(
            __dirname,
            '..',
            'public',
            'ftx1-remote.html'
        )
    );
});

router.get(['/ic7300', '/ic7600', '/ic7610'], (_req, res) => {
    res.sendFile(
        path.join(
            __dirname,
            '..',
            'public',
            'ic7300-remote.html'
        )
    );
});

router.get('/qmx', (_req, res) => {
    res.sendFile(
        path.join(
            __dirname,
            '..',
            'public',
            'qmx-remote.html'
        )
    );
});


router.get('/rgo', (_req, res) => {
    res.sendFile(
        path.join(
            __dirname,
            '..',
            'public',
            'rgo-remote.html'
        )
    );
});


router.get('/contest-manager', (_req, res) => {
    res.sendFile(
        path.join(
            __dirname,
            '..',
            'public',
            'contest-manager.html'
        )
    );
});


router.get('/contest', (_req, res) => {
    res.sendFile(
        path.join(
            __dirname,
            '..',
            'public',
            'contest.html'
        )
    );
});
export default router;
