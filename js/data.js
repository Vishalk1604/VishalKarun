// All portfolio content lives here. Edit this file to update projects, achievements and links.

export const LINKS = {
  email: 'vishalkarun0205@gmail.com',
  linkedin: 'https://www.linkedin.com/in/vishalkarun/',
  github: 'https://github.com/Vishalk1604',
  resume: 'assets/Vishal_Karun_Resume.pdf',
};

export const PROJECTS = [
  {
    id: 'cairn',
    title: 'Cairn',
    kind: 'Product',
    year: '2026',
    tagline: 'Your inbox has deadlines in it. Cairn finds them.',
    summary:
      'A notes and deadline app for Android and Windows. It reads Gmail and Google Classroom every ten minutes, picks out what matters, and turns every deadline into a reminder on your phone and desktop widgets. Running as an invite-only beta.',
    role: 'Design, apps, backend and website',
    bullets: [
      'Architected a pnpm + Turborepo monorepo of ~30,000 lines of TypeScript and Rust: 4 apps and 4 shared packages.',
      'Made a Cloudflare Worker the confidential OAuth 2.0 broker (PKCE, AES-GCM-sealed refresh tokens); its cron fans out through HMAC-authenticated self-calls to fit the free plan’s 10 ms CPU and 50-subrequest limits.',
      'Added LLM triage (GPT-OSS 20B with a Nemotron fallback) that ranks mail and extracts deadlines, with rules for users without an API key.',
      'Hand-coded the product site: a 36-token CSS design system, fluid clamp() type, an animated isometric SVG explainer, SEO, Open Graph and ARIA.',
      'Wrote 527 Vitest tests; GitHub Actions runs CI and builds, signs and publishes releases: 3 releases in 7 weeks.',
    ],
    stats: [['30K', 'lines of code'], ['527', 'unit tests'], ['3', 'releases in 7 weeks']],
    stack: ['TypeScript', 'React', 'React Native', 'Rust · Tauri', 'Vite', 'Cloudflare Workers', 'D1', 'Firebase', 'OAuth 2.0', 'Vitest', 'GitHub Actions'],
    links: [['Live site', 'https://getcairn.web.app'], ['GitHub', 'https://github.com/Vishalk1604/Cairn']],
    cover: { type: 'shot', src: 'assets/img/shot-cairn.webp', bg: '#0b0a09', accent: '#f5a524' },
  },
  {
    id: 'lumina',
    title: 'Lumina',
    kind: 'Computer vision',
    year: '2026',
    tagline: 'Is that gold real? Ask a phone camera.',
    summary:
      'A non-destructive gold authentication system for bank gold loans. It verifies pledged gold from phone photos: it recovers the piece’s 3D volume so that density can expose plated, hollow and low-karat fakes. Placed 4th of 1,560 teams at the Canara Bank National Cyber Hackathon, with me as team lead.',
    role: 'Team lead (5 members)',
    bullets: [
      'Pipeline: ChArUco camera calibration, U-Net segmentation and space carving to rebuild the object’s volume, then density to catch fakes.',
      'Trained on 324 synthetic Unreal Engine 5 renders, then fine-tuned and validated leave-one-object-out on 18 real gold pieces.',
      'Reached 0.92 IoU, ~8% volume error on unseen pieces and ~1.7% on re-scans; shipped as a FastAPI app with a 3D viewer.',
    ],
    stats: [['4th', 'of 1,560 teams'], ['0.92', 'segmentation IoU'], ['~1.7%', 're-scan volume error']],
    stack: ['Python', 'PyTorch', 'OpenCV', 'scikit-learn', 'Unreal Engine 5', 'FastAPI'],
    links: [],
    cover: { type: 'gen', motif: 'rings', bg: '#17120a', accent: '#e8b04a', metric: '4th', metricLabel: 'of 1,560 teams' },
  },
  {
    id: 'teachable-vision',
    title: 'Teachable Vision',
    kind: 'Full-stack ML',
    year: '2026',
    tagline: 'Train an image classifier without writing a line of code.',
    summary:
      'A no-code platform to train, test, deploy and share image classifiers. Drop in images, watch the model learn live, then call it from its own REST API.',
    bullets: [
      'Built a React + TypeScript SPA of reusable components (React Router, Zustand, Tailwind CSS, drag-and-drop) over a FastAPI REST API.',
      'Streamed live training metrics to Chart.js dashboards over WebSockets.',
      'Added JWT and Google sign-in, per-model REST APIs with OpenAPI docs, pytest integration tests, and Docker Compose with PostgreSQL and nginx.',
    ],
    stats: [['Live', 'training metrics'], ['Per-model', 'REST APIs']],
    stack: ['React', 'TypeScript', 'Tailwind CSS', 'Zustand', 'Chart.js', 'FastAPI', 'PostgreSQL', 'WebSockets', 'JWT', 'Docker'],
    links: [['GitHub', 'https://github.com/Vishalk1604/Teachable-vision']],
    cover: { type: 'gen', motif: 'grid', bg: '#0f1020', accent: '#8f9cff', metric: 'No code', metricLabel: 'train · test · deploy' },
  },
  {
    id: 'kal-nahi-aaj',
    title: 'Kal Nahi, Aaj',
    kind: 'Web app',
    year: '2026',
    tagline: 'Not tomorrow, today. A quiet health companion.',
    summary:
      'A no-login, mobile-first web app that takes someone from a nagging symptom to one small, doable care step in about two minutes. Won 2nd Position at the DesignVerse 2026 design hackathon.',
    role: 'Design and development',
    bullets: [
      'Designed and built in React + TypeScript with Vite, Tailwind CSS and Framer Motion.',
      'React Context API and useReducer for state, saved to localStorage: no account, nothing leaves the phone.',
      'Deployed on Vercel.',
    ],
    stats: [['2nd', 'DesignVerse 2026'], ['~2 min', 'symptom to next step']],
    stack: ['React', 'TypeScript', 'Vite', 'Tailwind CSS', 'Framer Motion', 'Vercel'],
    links: [['Live site', 'https://kal-nhi-aaj.vercel.app'], ['GitHub', 'https://github.com/Vishalk1604/Kal-Nhi-Aaj']],
    cover: { type: 'shot', src: 'assets/img/shot-kna.webp', bg: '#f7efe6', accent: '#e07a5f' },
  },
  {
    id: 'trustshield',
    title: 'TrustShield',
    kind: 'Fraud detection',
    year: '2026',
    tagline: 'Every loan packet scored 0–100, with the evidence to back it.',
    summary:
      'A loan-document fraud detection platform. It combines image forensics, ID and QR checks, a forgery-localisation model, ML risk scoring and a fraud-ring graph into one score with an evidence chain a reviewer can follow.',
    bullets: [
      'Built 3 services (2 FastAPI services and a React dashboard) that score each loan packet 0–100.',
      'Forgery U-Net: 1.00 recall, 0.95 localisation IoU and 0 of 80 clean documents falsely flagged on a synthetic held-out set.',
      'A fraud-ring graph built with NetworkX sits alongside the per-document checks in the final score.',
    ],
    stats: [['1.00', 'forgery recall'], ['0 / 80', 'false positives']],
    stack: ['Python', 'FastAPI', 'React', 'PyTorch', 'NetworkX', 'pytest'],
    links: [['GitHub', 'https://github.com/Vishalk1604/TrustShield']],
    cover: { type: 'gen', motif: 'graph', bg: '#0a1715', accent: '#5fd4b0', metric: '1.00', metricLabel: 'forgery recall' },
  },
  {
    id: 'offroad',
    title: 'Off-Road Segmentation',
    kind: 'Research',
    year: '2026',
    tagline: 'Teaching a vision transformer to see trails it has never seen.',
    summary:
      'A parameter-efficient domain-generalisation model for off-road semantic segmentation, built to hold up on terrain it was never trained on.',
    bullets: [
      'Frozen DINOv3 ViT-L/16 backbone with Rein adapters and a DPT decoder: only 30.5M of 333M parameters trainable.',
      'Lifted validation mIoU from 0.30 to 0.70 (+134%) and unseen-domain mIoU from 0.22 to 0.32 (+42%).',
      'Ablations rejected PASTA and copy-paste augmentation as over-regularising; found and fixed a starter-code bug that silently dropped a class.',
    ],
    stats: [['+134%', 'validation mIoU'], ['+42%', 'unseen-domain mIoU']],
    stack: ['Python', 'PyTorch', 'Hugging Face Transformers', 'DINOv3', 'ViT'],
    links: [['GitHub', 'https://github.com/Vishalk1604/Offroad_Semantic_Segmentation']],
    cover: { type: 'gen', motif: 'contours', bg: '#14140c', accent: '#c9d36a', metric: '+134%', metricLabel: 'validation mIoU' },
  },
  {
    id: 'gymapp',
    title: 'GymApp',
    kind: 'Progressive web app',
    year: '2026',
    tagline: 'A gym planner that works with zero bars of signal.',
    summary:
      'An installable, offline-first gym planner for Android and iPhone, written in plain JavaScript, HTML and CSS with no framework.',
    bullets: [
      'Service-worker caching keeps it fully usable offline; installs from Chrome on Android and Safari on iPhone.',
      'Data lives in localStorage with undo and JSON backup and restore.',
      'Hosted on GitHub Pages.',
    ],
    stats: [['0 KB', 'of framework'], ['100%', 'offline']],
    stack: ['JavaScript', 'HTML5', 'CSS3', 'Service Worker', 'PWA', 'GitHub Pages'],
    links: [['Live app', 'https://vishalk1604.github.io/gymapp/'], ['GitHub', 'https://github.com/Vishalk1604/gymapp']],
    cover: { type: 'phone', src: 'assets/img/shot-gym.webp', bg: '#0d0f0c', accent: '#c6f432' },
  },
];
