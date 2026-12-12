import { IssueCode } from './types';

const TEXT: Record<IssueCode, string> = {
  required: 'This is required.',
  too_long: 'Too long.',
  too_short: 'Too short.',
  too_many: 'Too many items.',
  too_few: 'Add at least one.',
  bad_url: 'Use a full https:// link.',
  bad_option: 'Pick one of the options.',
  bad_ref: 'This does not exist yet.',
  bad_slug: 'Use lowercase letters, numbers and dashes only.',
  bad_number: 'Enter a number.',
  out_of_range: 'Number is out of range.',
  bad_date: 'Use a date like 2027-01-15 or 2027-01-15T10:00:00Z.',
  past_date: 'This date is in the past.',
  bad_type: 'This value has the wrong type.',
  duplicate: 'Duplicate value.',
  source_required: 'Add a source note or link.'
};

export const issueMessage = (code: string): string => (TEXT as Record<string, string>)[code] ?? 'Please check this value.';
