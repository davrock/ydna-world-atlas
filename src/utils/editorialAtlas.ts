/**
 * Shared public-dataset & editorial helpers across the 3-Tier Y-DNA Atlas Suite:
 * 1. Public ISOGG / YFull / academic SNP Alias Resolver + cross-tier jump URLs
 * 2. Public NOAA / NGRIP Paleoclimate & Historical Shock Horizons for LTT timelines
 * 3. Public Harvard Reich Lab AADR / published academic paper citations & DOIs
 * 4. ISO-3166 numeric country map for Ancient-vs-Modern hotspot choropleth overlays
 */

export interface PaleoclimateHorizon {
  id: string;
  start: number;
  end: number;
  label: string;
  shortLabel: string;
  color: string;
  stroke: string;
  note: string;
  globalOnly?: boolean;
}

export const PALEOCLIMATE_HORIZONS: PaleoclimateHorizon[] = [
  {
    id: 'lgm',
    start: -24500,
    end: -17000,
    label: 'Last Glacial Maximum',
    shortLabel: 'LGM',
    color: 'rgba(59, 130, 246, 0.10)',
    stroke: '#3b82f6',
    note: 'Peak Ice Age refugia (~24.5–17 ka BCE; NGRIP δ¹⁸O minimum) constricting Eurasian hunter-gatherer lineages.',
    globalOnly: true,
  },
  {
    id: 'yd',
    start: -10900,
    end: -9700,
    label: 'Younger Dryas Cold Snap',
    shortLabel: 'Younger Dryas',
    color: 'rgba(14, 165, 233, 0.12)',
    stroke: '#0284c7',
    note: 'Abrupt return to glacial cold (~10,900–9,700 BCE) right before the Holocene Neolithic transition.',
    globalOnly: true,
  },
  {
    id: '42ka',
    start: -2250,
    end: -2050,
    label: '4.2 ka Megadrought',
    shortLabel: '4.2 ka Drought',
    color: 'rgba(217, 119, 6, 0.12)',
    stroke: '#d97706',
    note: 'Severe multi-century aridification (~2250–2050 BCE) coinciding with Old Kingdom / Akkadian collapse and Bronze Age realignments.',
  },
  {
    id: 'lba',
    start: -1250,
    end: -1150,
    label: 'Late Bronze Age Collapse',
    shortLabel: 'LBA Collapse',
    color: 'rgba(180, 83, 9, 0.12)',
    stroke: '#b45309',
    note: 'Systemic Bronze Age contraction (~1250–1150 BCE) overlapping the deep branching trough across Western & Central European clades.',
  },
  {
    id: 'rwp',
    start: -250,
    end: 400,
    label: 'Roman Warm Period',
    shortLabel: 'Roman Warm',
    color: 'rgba(22, 163, 74, 0.08)',
    stroke: '#16a34a',
    note: 'Sustained mild European climate (~250 BCE–400 CE; Büntgen et al.) supporting agricultural expansion and Iron Age / Roman demographic growth.',
  },
  {
    id: 'lalia',
    start: 536,
    end: 660,
    label: '536 CE Volcanic Winter (LALIA)',
    shortLabel: '536 CE LALIA',
    color: 'rgba(37, 99, 235, 0.13)',
    stroke: '#1d4ed8',
    note: 'Late Antique Little Ice Age (536–660 CE volcanic double-winter + Justinianic Plague; Büntgen et al. 2016 Nature Geoscience).',
  },
  {
    id: 'mwp',
    start: 950,
    end: 1250,
    label: 'Medieval Climate Anomaly',
    shortLabel: 'Medieval Warm',
    color: 'rgba(202, 138, 4, 0.08)',
    stroke: '#ca8a04',
    note: 'North Atlantic warming (~950–1250 CE) coinciding with High Medieval population boom and North Sea / Norse expansion.',
  },
  {
    id: 'plague',
    start: 1347,
    end: 1353,
    label: 'Black Death (1347–1353)',
    shortLabel: 'Black Death',
    color: 'rgba(220, 38, 38, 0.18)',
    stroke: '#dc2626',
    note: 'Second Plague Pandemic (~30–60% European mortality) overlapping the 1300–1400 CE branching contraction.',
  },
];

// Public ISOGG / YFull / academic SNP alias -> canonical FTDNA Discover shorthand
export const SNP_ALIASES: Record<string, string> = {
  s116: 'R-P312',
  p312: 'R-P312',
  m529: 'R-L21',
  s145: 'R-L21',
  l21: 'R-L21',
  s21: 'R-U106',
  m405: 'R-U106',
  u106: 'R-U106',
  s28: 'R-U152',
  u152: 'R-U152',
  s250: 'R-DF27',
  df27: 'R-DF27',
  pf6542: 'R-L151',
  l151: 'R-L151',
  l11: 'R-L151',
  cts1194: 'R-S1194',
  s1194: 'R-S1194',
  df100: 'R-CTS4528',
  cts4528: 'R-CTS4528',
  a8043: 'R-A8041',
  cts1078: 'R-Z2103',
  z2103: 'R-Z2103',
  m269: 'R-M269',
  m343: 'R-M343',
  v88: 'R-V88',
  df19: 'R-DF19',
  l238: 'R-L238',
  m222: 'R-M222',
  m420: 'R-M420',
  m198: 'R-M198',
  m253: 'I-M253',
  m438: 'I-M438',
  p215: 'I-M438',
  m201: 'G-M201',
  p15: 'G-P15',
  m172: 'J-M172',
  m267: 'J-M267',
  m96: 'E-M96',
  v13: 'E-V13',
  m2: 'E-M2',
  m231: 'N-M231',
  m175: 'O-M175',
  m242: 'Q-M242',
  m130: 'C-M130',
  m184: 'T-M184',
  m20: 'L-M20',
  m69: 'H-M69',
  m174: 'D-M174',
  m60: 'B-M60',
  pr2921: 'A-PR2921',
  // Short R-S1194 common equivalents
  s14328: 'R-S14328',
  s1211: 'R-S1211',
  s15363: 'R-S15363',
  s6868: 'R-S6868',
  a8039: 'R-A8039',
  a8472: 'R-A8472',
  fgc71677: 'R-FGC71677',
  by755: 'R-BY755',
  s11899: 'R-S11899',
};

export function resolveSnpAlias(raw: string): { canonical: string | null; aliasUsed: string | null } {
  const clean = raw.trim().toLowerCase().replace(/^[a-z]-/, '');
  if (!clean) return { canonical: null, aliasUsed: null };
  const hit = SNP_ALIASES[clean];
  if (!hit) return { canonical: null, aliasUsed: null };
  const alreadySame = hit.toLowerCase() === raw.trim().toLowerCase() || hit.toLowerCase().endsWith(`-${clean}`);
  return { canonical: hit, aliasUsed: alreadySame ? null : raw.trim().toUpperCase() };
}

export function yfullUrl(clade: string): string {
  const short = clade.includes('-') ? clade : clade;
  return `https://www.yfull.com/tree/${encodeURIComponent(short)}/`;
}

export interface AncientCitation {
  citation: string;
  doi: string;
  doiUrl: string;
  dataset: string;
}

const AADR_DEFAULT: AncientCitation = {
  citation: 'Allen Ancient DNA Resource (AADR v62.0; Mallick et al. 2024, Scientific Data)',
  doi: '10.1038/s41597-024-03031-7',
  doiUrl: 'https://doi.org/10.1038/s41597-024-03031-7',
  dataset: 'AADR Public Academic',
};

export function getAncientCitation(sample: {
  code?: string;
  name?: string;
  site?: string | null;
  culture?: string | null;
}): AncientCitation {
  const hay = `${sample.code || ''} ${sample.name || ''} ${sample.site || ''} ${sample.culture || ''}`.toLowerCase();
  if (hay.includes('unterhautzenthal') || hay.includes('uzh0')) {
    return {
      citation: 'Papac et al. (2021), Science Advances — Dynamic changes in genomic and social structures in third millennium BCE central Europe',
      doi: '10.1126/sciadv.abi6941',
      doiUrl: 'https://doi.org/10.1126/sciadv.abi6941',
      dataset: 'Published Study + AADR',
    };
  }
  if (hay.includes('kuckenburg') || hay.includes('kuc0')) {
    return {
      citation: 'Orfanou et al. (2024), Nature Communications — Late Bronze Age inhumation & isotopic structure at Kuckenburg',
      doi: '10.1038/s41467-024-52157-8',
      doiUrl: 'https://doi.org/10.1038/s41467-024-52157-8',
      dataset: 'Published Study + AADR',
    };
  }
  if (hay.includes('collegno') || hay.includes('longobard')) {
    return {
      citation: 'Amorim et al. (2018), Nature Communications — Understanding 6th-century barbarian social organization and migration through paleogenomics',
      doi: '10.1038/s41467-018-06024-4',
      doiUrl: 'https://doi.org/10.1038/s41467-018-06024-4',
      dataset: 'Published Study + AADR',
    };
  }
  if (hay.includes('pocklington') || hay.includes('wetwang') || hay.includes('slonk hill') || hay.includes('duxford') || hay.includes('bucy')) {
    return {
      citation: 'Patterson et al. (2022), Nature — Large-scale migration into Britain during the Middle to Late Bronze Age',
      doi: '10.1038/s41586-021-04287-4',
      doiUrl: 'https://doi.org/10.1038/s41586-021-04287-4',
      dataset: 'Published Study + AADR',
    };
  }
  if (hay.includes('hatherdene') || hay.includes('alt-inden') || hay.includes('valkenburg') || hay.includes('vester egesborg')) {
    return {
      citation: 'Gretzinger et al. (2022), Nature — The Anglo-Saxon migration and the formation of the early English gene pool',
      doi: '10.1038/s41586-022-05247-2',
      doiUrl: 'https://doi.org/10.1038/s41586-022-05247-2',
      dataset: 'Published Study + AADR',
    };
  }
  if (hay.includes('st johns hospital') || hay.includes('st. johns 196')) {
    return {
      citation: 'Hui et al. (2024), Current Biology — Genetic history of Cambridgeshire before and after the Black Death',
      doi: '10.1016/j.cub.2023.12.028',
      doiUrl: 'https://doi.org/10.1016/j.cub.2023.12.028',
      dataset: 'Published Study + AADR',
    };
  }
  if (hay.includes('oxford') || hay.includes('viking') || hay.includes('faroe')) {
    return {
      citation: 'Margaryan et al. (2020), Nature — Population genomics of the Viking world',
      doi: '10.1038/s41586-020-2688-8',
      doiUrl: 'https://doi.org/10.1038/s41586-020-2688-8',
      dataset: 'Published Study + AADR',
    };
  }
  if (hay.includes('bell beaker')) {
    return {
      citation: 'Olalde et al. (2018), Nature — The Beaker phenomenon and the genomic transformation of northwest Europe',
      doi: '10.1038/nature25738',
      doiUrl: 'https://doi.org/10.1038/nature25738',
      dataset: 'Published Study + AADR',
    };
  }
  if (hay.includes('yamnaya') || hay.includes('corded ware') || hay.includes('steppe')) {
    return {
      citation: 'Allentoft et al. (2024), Nature — Population genomics of post-glacial western Eurasia',
      doi: '10.1038/s41586-023-06865-0',
      doiUrl: 'https://doi.org/10.1038/s41586-023-06865-0',
      dataset: 'Published Study + AADR',
    };
  }
  if (/^i\d{4,5}\b/.test((sample.code || '').toLowerCase()) && !sample.site) {
    return {
      citation: 'Akbari et al. (2024), bioRxiv preprint — Pervasive findings of directional selection realize the promise of ancient DNA',
      doi: '10.1101/2024.09.20.613915',
      doiUrl: 'https://doi.org/10.1101/2024.09.20.613915',
      dataset: 'Preprint + AADR',
    };
  }
  return AADR_DEFAULT;
}

// ISO-3166 numeric code -> standard country name matching Discover country tables
export const ISO_NUM_TO_COUNTRY: Record<string, string> = {
  '528': 'Netherlands',
  '826': 'United Kingdom',
  '372': 'Ireland',
  '276': 'Germany',
  '250': 'France',
  '056': 'Belgium',
  '208': 'Denmark',
  '752': 'Sweden',
  '578': 'Norway',
  '380': 'Italy',
  '724': 'Spain',
  '616': 'Poland',
  '040': 'Austria',
  '756': 'Switzerland',
  '203': 'Czechia',
  '348': 'Hungary',
  '620': 'Portugal',
  '246': 'Finland',
  '840': 'United States',
  '124': 'Canada',
  '036': 'Australia',
  '554': 'New Zealand',
  '643': 'Russia',
  '804': 'Ukraine',
  '356': 'India',
  '156': 'China',
  '392': 'Japan',
  '410': 'South Korea',
  '792': 'Turkey',
  '364': 'Iran',
  '682': 'Saudi Arabia',
  '818': 'Egypt',
  '504': 'Morocco',
  '012': 'Algeria',
  '566': 'Nigeria',
  '404': 'Kenya',
  '710': 'South Africa',
  '076': 'Brazil',
  '484': 'Mexico',
  '032': 'Argentina',
  '300': 'Greece',
  '642': 'Romania',
  '100': 'Bulgaria',
  '688': 'Serbia',
  '191': 'Croatia',
  '703': 'Slovakia',
  '440': 'Lithuania',
  '428': 'Latvia',
  '233': 'Estonia',
  '112': 'Belarus',
  '352': 'Iceland',
  '234': 'Faroe Islands',
};

export function normalizeCountryKey(name: string): string {
  const n = name.trim().toLowerCase();
  if (n === 'england' || n === 'scotland' || n === 'wales' || n === 'northern ireland' || n === 'uk' || n === 'great britain') {
    return 'united kingdom';
  }
  if (n === 'czech republic') return 'czechia';
  if (n === 'usa' || n === 'us') return 'united states';
  if (n === 'russian federation') return 'russia';
  if (n === 'türkiye' || n === 'turkiye') return 'turkey';
  return n;
}
