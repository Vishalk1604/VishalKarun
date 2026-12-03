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
    cover: { type: 'browser', src: 'assets/img/shot-cairn.webp', url: 'getcairn.web.app', icon: 'cairn', accent: '#f5a524', glow: [82, 18], tilt: -2.5 },
  },
  {
    id: 'lumina',
    title: 'Lumina',
    kind: 'Computer vision',
    year: '2026',
    tagline: 'Tells real gold from plated, hollow and under-karat fakes, without cutting it.',
    summary:
      'A non-destructive gold authentication station for bank gold loans. Weigh the piece, photograph it from nine calibrated angles, and it measures the true volume, and so the density, that gives fakes away. Placed 4th of 1,560 teams at the Canara Bank National Cyber Hackathon, with me as team lead.',
    role: 'Team lead (5 members)',
    bullets: [
      'Nine calibrated views (top, a 45° ring and a low ring that sees thickness) on a printed ChArUco board; space carving builds the piece’s hull in real millimetres, a learned correction turns it into true volume, and weight ÷ volume is screened against the declared karat.',
      'U-Net (MiT-B2) segmentation trained on 324 synthetic Unreal Engine 5 renders, then fine-tuned on real gold: 0.92 IoU on views it never saw.',
      'Validated leave-one-object-out on real gold: 7.75% median volume error on a brand-new piece, 1.7% re-scanning an enrolled one, and 12 of 12 enrolled genuine pieces pass the density screen.',
      'Honest about limits: tungsten is as dense as gold, so a low-cost eddy-current add-on is planned for those cores.',
      'Product site with an interactive 3D model of the capture station and the density screen running live in the browser.',
    ],
    stats: [['4th', 'of 1,560 teams'], ['7.75%', 'median volume error'], ['0.92', 'segmentation IoU'], ['1.7%', 're-scan error']],
    stack: ['Python', 'PyTorch', 'OpenCV', 'U-Net · MiT-B2', 'Space carving', 'Unreal Engine 5', 'FastAPI'],
    links: [['Live site', 'https://spurious-gold-site.vercel.app/']],
    cover: { type: 'browser', src: 'assets/img/shot-lumina.webp', url: 'spurious-gold-site.vercel.app', icon: 'gem', accent: '#e9cf7a', glow: [78, 30], tilt: 2, metric: '4th', metricLabel: 'of 1,560 teams' },
  },
  {
    id: 'baymax',
    title: 'Baymax',
    kind: 'Health device + app',
    year: '2026',
    tagline: 'Check up first. Medicine only when it’s safe.',
    summary:
      'A personal health companion in two halves: an ESP32 device that measures heart rate, SpO₂ and body temperature, and a Flutter app that runs the check-up over Bluetooth. When six doctor-reviewed safety walls agree, the device releases one over-the-counter dose from a locked compartment. Started as my solo entry to Health Hackathon 2025, where it placed 5th.',
    bullets: [
      'ESP32 firmware guides the user through each reading on an OLED (MAX30102 for heart rate and SpO₂, MLX90614 for non-contact temperature), rejects implausible values and returns one clean line to the app.',
      'A rule-based, doctor-reviewed safety engine makes every decision, not an AI model: vital signs, red flags, contraindications, age, one safety question and a dose lock. The most cautious outcome always wins.',
      'The language model only turns a symptom description into about 60 standard codes; it never chooses a medicine and never sees the user’s identity or history.',
      'Dose locks count the same ingredient across brands (Dolo 650 is paracetamol); servos open one of six compartments, and a dose is recorded only after the device confirms it dropped.',
      'Flutter app for Android, Windows and web with a custom liquid-glass shader, reminders, clinic finder and PDF health reports; 36 automated tests of the rule engine.',
      'Product site with a 3D model of the device you can take apart, built with Vite and three.js.',
    ],
    stats: [['6', 'safety walls'], ['36', 'rule-engine tests'], ['5th', 'Health Hackathon 2025']],
    stack: ['ESP32', 'Arduino C++', 'Flutter', 'Dart', 'Firebase', 'Bluetooth', 'NVIDIA LLM', 'three.js', 'Vite'],
    links: [['Live site', 'https://ai-baymax-health-companion.vercel.app/'], ['GitHub', 'https://github.com/Vishalk1604/Baymax']],
    cover: { type: 'browser', src: 'assets/img/shot-baymax.webp', url: 'ai-baymax-health-companion.vercel.app', icon: 'pulse', accent: '#5cc8d6', glow: [72, 40], tilt: 2.5, metric: '6', metricLabel: 'doctor-reviewed safety walls' },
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
    cover: { type: 'phone', src: 'assets/img/shot-kna.webp', icon: 'sunrise', accent: '#ee8a6b', glow: [66, 42], tilt: 5 },
  },
  {
    id: 'offroad',
    title: 'Off-Road Segmentation',
    kind: 'Research',
    year: '2026',
    tagline: 'Train on one desert. Segment another.',
    summary:
      'Pixel-level scene understanding for off-road vehicles. The model learns from one synthetic desert (2,857 images) and is scored on 1,002 images of a second desert it has never seen, with different terrain, light, rocks and vegetation. Trained on a single 8 GB RTX 5060.',
    bullets: [
      'Frozen DINOv3 ViT-L/16 backbone with Rein adapters and a DPT decoder: only 30.5M of 333M parameters train, so the foundation model’s domain-general features stay intact.',
      'Loss of weighted cross-entropy, Dice and Lovász-Softmax plus a two-view consistency term that pushes the model to ignore colour and lighting; EMA weights, bf16, test-time augmentation.',
      'Four milestones: validation mIoU from 0.30 to 0.70 (+134%), unseen-desert mIoU from 0.22 to 0.32 across all 10 classes (+42%), and 0.45 on the 7 classes present there.',
      'Documented a negative result: stacking PASTA, rock copy-paste and decoder dropout over-regularised the model, and the post-mortem shows the remaining gap is distribution shift, not capacity.',
      'Found and fixed a starter-code bug that silently folded the Flowers class into background, and got training running on a Blackwell GPU with a CUDA 12.8 PyTorch build.',
      'Interactive results site: drag-to-compare predictions on the unseen desert, per-class charts and a confusion matrix.',
    ],
    stats: [['+134%', 'validation mIoU'], ['+42%', 'unseen-desert mIoU'], ['30.5M', 'of 333M params trained']],
    stack: ['Python', 'PyTorch', 'DINOv3 · ViT-L/16', 'Rein adapters', 'DPT decoder', 'Hugging Face Transformers'],
    links: [['Live site', 'https://offroad-semantic-segmentation.vercel.app/'], ['GitHub', 'https://github.com/Vishalk1604/Offroad_Semantic_Segmentation']],
    cover: { type: 'browser', src: 'assets/img/shot-offroad.webp', url: 'offroad-semantic-segmentation.vercel.app', icon: 'trail', accent: '#b9cf5c', glow: [60, 92], tilt: -2, metric: '+134%', metricLabel: 'validation mIoU' },
  },
];
