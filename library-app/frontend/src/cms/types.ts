export type ContentType =
  | 'club' | 'topic' | 'settings' | 'article' | 'podcast' | 'event'
  | 'titleContent' | 'reel' | 'roadmap' | 'weeklyIssue';

export type FieldKind =
  | 'text' | 'longtext' | 'markdown' | 'url' | 'select' | 'tags' | 'topicRefs' | 'titleRefs'
  | 'list' | 'number' | 'bool' | 'date' | 'image' | 'audio';

export type FieldPattern = 'slug' | 'https' | 'iso' | 'hhmm' | 'isoweek';

export interface FieldSpec {
  key: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  max?: number;
  min?: number;
  options?: string[];
  /** Sub-fields of each list item; a list of plain values uses one field with key ''. */
  of?: FieldSpec[];
  minItems?: number;
  maxItems?: number;
  pattern?: FieldPattern;
  refKind?: 'topic' | 'title' | 'club' | 'post' | 'roadmap';
  help?: string;
  showIf?: { key: string; equals: string };
}

export type IssueCode =
  | 'required' | 'too_long' | 'too_short' | 'too_many' | 'too_few' | 'bad_url' | 'bad_option'
  | 'bad_ref' | 'bad_slug' | 'bad_number' | 'out_of_range' | 'bad_date' | 'past_date' | 'bad_type'
  | 'duplicate' | 'source_required';

export interface Issue {
  field: string;
  code: IssueCode;
}

export interface ValidationCtx {
  titleIds?: ReadonlySet<string> | null;
  topicSlugs?: ReadonlySet<string> | null;
  clubIds?: ReadonlySet<string> | null;
  postIds?: ReadonlySet<string> | null;
  stageIds?: ReadonlySet<string> | null;
  issueIds?: ReadonlySet<string> | null;
  now?: string;
  publishing?: boolean;
}

export interface ContentSpec {
  type: ContentType;
  label: string;
  collection: string;
  titleKey: string;
  naturalKey: string;
  fields: FieldSpec[];
  variantKey?: string;
  variants?: Record<string, FieldSpec[]>;
  extra?: (value: Record<string, any>, ctx: ValidationCtx) => Issue[];
}
