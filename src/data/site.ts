// Everything on the Work and About pages is edited here.

export const contacts = [
  { label: 'Email', href: 'mailto:akhiln@clemson.edu' },
  { label: 'GitHub', href: 'https://github.com/nairakhils' },
  { label: 'arXiv', href: 'https://arxiv.org/search/astro-ph?searchtype=author&query=Nair,+A' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/akhilnair16' },
];

export const papers = [
  {
    year: '2026',
    venue: 'arXiv, June 2026',
    title: 'Stochastic variability in binary accretion',
    authors: 'Nair, A.; Zrake, J.',
    href: 'https://arxiv.org/abs/2606.28499',
  },
  {
    year: '2022',
    venue: 'MNRAS 511, 4',
    title: 'Fraction of broad absorption line quasars in different radio morphologies',
    authors: 'Nair, A.; Vivek, M.',
    href: 'https://scixplorer.org/abs/2022MNRAS.511.4946N/abstract',
  },
];

export const software = [
  {
    name: 'nest',
    stack: 'CUDA / C++',
    desc: 'A GPU project, in the works. Details soon.',
    href: null,
  },
  {
    name: 'swirl',
    stack: 'JAX + CuPy / CUDA',
    desc: '1D compressible Euler solver. WENO5-JS/Z reconstruction, Lax-Friedrichs splitting, fused RawKernels with shared-memory tiling.',
    href: 'https://github.com/nairakhils/swirl',
  },
  {
    name: 'sailfish',
    stack: 'Rust / GPU',
    desc: 'GPU-accelerated astrophysical gasdynamics code from Clemson CAL. Used for binary black hole accretion simulations on the Palmetto cluster.',
    href: 'https://github.com/clemson-cal/sailfish',
  },
  {
    name: 'gw_cbc',
    stack: 'Python / Streamlit',
    desc: 'Interactive gravitational waveform analysis in the browser, built on PyCBC.',
    href: 'https://github.com/nairakhils/gw_cbc',
  },
  {
    name: 'glyphworks',
    stack: 'JSX / HTML / CSS',
    desc: 'Scientific visualization experiments.',
    href: 'https://glyphworks.vercel.app/',
  },
];

export const facts = [
  ['Role', 'PhD student, Computational Astrophysics Lab, Clemson University'],
  ['Focus', 'Binary black hole systems'],
  ['Methods', 'Hydrodynamics, semi-analytical, theoretical'],
  ['Stack', 'C++, CUDA, JAX / Python, JS'],
  ['Compute', 'Multi-GPU, HPC clusters, Metal'],
  ['Location', 'Somewhere, Earth'],
] as const;

export const timeline = [
  {
    when: 'TBD',
    what: 'Postdoc, somewhere',
    note: 'Will potentially consider offers from anywhere with good coffee and fast GPUs.',
  },
  {
    when: '2023 to now',
    what: 'PhD Physics, Clemson University',
    note: 'Computational hydrodynamics and binary black hole systems.',
  },
  {
    when: 'Before that',
    what: 'MSc Physics, University of Mumbai',
    note: 'Began work on quasars and CNNs for radio morphology classification.',
  },
  {
    when: 'First',
    what: 'BSc Physics, Ramnarain Ruia College, Mumbai',
    note: 'Began computational physics research.',
  },
];
