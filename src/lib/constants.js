export const SUBJECTS = ['Physics', 'Chemistry', 'Botany', 'Zoology'];

export const SUBJECT_META = {
  Physics: { color: '#60a5fa', icon: 'Atom', short: 'PHY' },
  Chemistry: { color: '#a78bfa', icon: 'FlaskConical', short: 'CHE' },
  Botany: { color: '#34d399', icon: 'Leaf', short: 'BOT' },
  Zoology: { color: '#fbbf24', icon: 'Bug', short: 'ZOO' },
};

export const CHAPTERS = {
  Physics: [
    'Units and Measurements',
    'Motion in a Straight Line',
    'Laws of Motion',
    'Work, Energy and Power',
    'Rotational Motion',
    'Gravitation',
    'Thermodynamics',
    'Oscillations and Waves',
    'Electrostatics',
    'Current Electricity',
    'Magnetism and Moving Charges',
    'Electromagnetic Induction',
    'Optics',
    'Dual Nature of Matter',
    'Atoms and Nuclei',
    'Semiconductor Electronics',
  ],
  Chemistry: [
    'Some Basic Concepts of Chemistry',
    'Structure of Atom',
    'Chemical Bonding',
    'States of Matter',
    'Thermodynamics',
    'Equilibrium',
    'Redox Reactions',
    'Solutions',
    'Electrochemistry',
    'Chemical Kinetics',
    'p-Block Elements',
    'd- and f-Block Elements',
    'Coordination Compounds',
    'Haloalkanes and Haloarenes',
    'Alcohols, Phenols and Ethers',
    'Aldehydes, Ketones and Carboxylic Acids',
    'Amines and Biomolecules',
  ],
  Botany: [
    'The Living World',
    'Biological Classification',
    'Plant Kingdom',
    'Morphology of Flowering Plants',
    'Anatomy of Flowering Plants',
    'Cell: The Unit of Life',
    'Photosynthesis in Higher Plants',
    'Respiration in Plants',
    'Plant Growth and Development',
    'Sexual Reproduction in Flowering Plants',
    'Principles of Inheritance and Variation',
    'Molecular Basis of Inheritance',
    'Organisms and Populations',
    'Ecosystem',
    'Biodiversity and Conservation',
  ],
  Zoology: [
    'Animal Kingdom',
    'Structural Organisation in Animals',
    'Breathing and Exchange of Gases',
    'Body Fluids and Circulation',
    'Excretory Products and their Elimination',
    'Locomotion and Movement',
    'Neural Control and Coordination',
    'Chemical Coordination and Integration',
    'Human Reproduction',
    'Reproductive Health',
    'Human Health and Disease',
    'Evolution',
    'Biotechnology: Principles and Processes',
    'Biotechnology and its Applications',
  ],
};

export const DIFFICULTIES = ['easy', 'medium', 'hard'];

export const QUESTION_TYPES = [
  { value: 'mcq', label: 'Multiple Choice' },
  { value: 'multiple_select', label: 'Multiple Select' },
  { value: 'assertion_reason', label: 'Assertion & Reason' },
  { value: 'numerical', label: 'Numerical' },
];

export const TYPE_LABEL = {
  mcq: 'Multiple Choice',
  multiple_select: 'Multiple Select',
  assertion_reason: 'Assertion & Reason',
  numerical: 'Numerical',
};

export const TYPE_SHORT = {
  mcq: 'MCQ',
  multiple_select: 'Multi',
  assertion_reason: 'A&R',
  numerical: 'Num',
};

export const ASSERTION_OPTIONS = [
  { id: 'A', text: 'Both A and R are true and R is the correct explanation of A' },
  { id: 'B', text: 'Both A and R are true but R is not the correct explanation of A' },
  { id: 'C', text: 'A is true but R is false' },
  { id: 'D', text: 'A is false but R is true' },
];

export const OPTION_KEYS = ['A', 'B', 'C', 'D', 'E'];

export const PALETTE_LEGEND = [
  { key: 'visited', label: 'Not answered', color: '#ef4444' },
  { key: 'not-visited', label: 'Not visited', color: '' },
  { key: 'answered', label: 'Answered', color: '#10b981' },
  { key: 'marked', label: 'Marked for review', color: '#8b5cf6' },
  { key: 'marked-answered', label: 'Answered & marked', color: '#8b5cf6' },
];

export const DEFAULT_MARKS = 4;
export const DEFAULT_NEGATIVE = 1;
export const DEFAULT_DURATION = 180;
export const MAX_IMAGE_MB = 5;
export const MAX_IMAGES = 10;
