export interface LttSeries {
  key: string;
  label: string;
  short_label: string;
  color: string;
  clade_count: number;
  testers_total: number;
  raw_per_century: number[];
  ci_smoothed_per_century: number[];
  light_smoothed_per_century: number[];
  ci_rate_per_100: (number | null)[];
  light_rate_per_100: (number | null)[];
  raw_rate_per_100: (number | null)[];
  cumulative_clades: number[];
}

export interface AncientSample {
  code: string;
  name: string;
  haplogroup: string;
  major_clade: string;
  major_clade_label: string;
  color: string;
  year_mean: number | null;
  year_upper: number | null;
  year_lower: number | null;
  country: string | null;
  site: string | null;
  culture: string | null;
  time_period: string | null;
  lat: number | null;
  lon: number | null;
  uncertain_placement: boolean;
  discover_url: string;
  ancestors: string[];
  pub?: string;
  doi?: string;
  mtdna?: string;
  date_method?: string;
  c14_date?: string;
  cov?: number;
}

export interface CountryStat {
  country: string;
  count: number;
  share_of_known_pct: number;
  ftdna_denominator: number | null;
  prevalence_pct: number | null;
  prevalence_ci95_low: number | null;
  prevalence_ci95_high: number | null;
  pop_millions: number | null;
  tests_per_million: number | null;
  est_living_men: number | null;
  est_living_men_low: number | null;
  est_living_men_high: number | null;
  is_diaspora: boolean;
}

export interface MajorClade {
  clade: string;
  label: string;
  region_tag: string;
  parent: string | null;
  depth: number;
  bucket: string;
  color: string;
  formed_mean: number | null;
  tmrca_mean: number | null;
  bottleneck_yrs: number | null;
  child_count: number;
  global_testers: number;
  global_known_origin: number;
  share_of_world_pct: number;
  ancient_count: number;
  discover_url: string;
  deep_atlas_url?: string | null;
  countries: CountryStat[];
}

export interface PhyloNode {
  clade: string;
  parent: string | null;
  depth: number;
  major_clade: string;
  color: string;
  formed_mean: number | null;
  tmrca_mean: number | null;
  bottleneck_yrs: number | null;
  variants_count: number;
  testers: number;
  child_count: number;
  expanded: boolean;
  discover_url: string;
}

export interface HeatmapCell {
  country: string;
  clade: string;
  count: number;
  denominator: number | null;
  prevalence_pct: number | null;
  est_living_men: number | null;
}

export interface LookupClade {
  clade: string;
  parent: string | null;
  tmrca_mean: number | null;
  formed_mean: number | null;
  testers: number;
  major_clade: string;
  ancestors: string[];
}

export interface AtlasData {
  meta: {
    generated_at_utc: string;
    discover_tree_version: string;
    discover_clades_loaded: number;
    discover_clades_expanded: number;
    expand_policy: {
      r1b_min_testers: number;
      major_eur_min_testers: number;
      global_min_testers: number;
    };
    global_world_testers: number;
    global_known_origin_testers: number;
    ancient_total: number;
    ancient_geocoded: number;
    ancient_pending_coords: number;
    major_haplogroups_count: number;
  };
  ltt: {
    bins: number[];
    series: Record<string, LttSeries>;
    detected_peaks: { year: number; smoothed_splits: number; raw_splits: number }[];
    clades_plotted: number;
    pre_window_clades: number;
  };
  phylogeny: {
    nodes: PhyloNode[];
    starbursts: PhyloNode[];
    bottlenecks: PhyloNode[];
  };
  ancient: {
    geocoded: AncientSample[];
    pending_coords: AncientSample[];
    buckets: { key: string; label: string; color: string }[];
  };
  major_clades: MajorClade[];
  heatmap: {
    countries: string[];
    clades: { clade: string; label: string; color: string }[];
    cells: HeatmapCell[];
  };
  lookup: {
    clades: LookupClade[];
  };
}
