import { ContentSpec } from '../types';

export const clubSpec: ContentSpec = {
  type: 'club', label: 'Club', collection: 'clubs', titleKey: 'name', naturalKey: 'slug',
  fields: [
    { key: 'name', label: 'Name', kind: 'text', required: true, max: 80 },
    { key: 'slug', label: 'Slug', kind: 'text', required: true, pattern: 'slug', max: 60 },
    { key: 'tagline', label: 'Tagline', kind: 'text', max: 120 },
    { key: 'description', label: 'Description', kind: 'longtext', required: true, max: 2000 },
    { key: 'logoUrl', label: 'Logo (under 200 KB)', kind: 'image' },
    {
      key: 'links', label: 'Links', kind: 'list', maxItems: 6,
      of: [
        { key: 'label', label: 'Label', kind: 'text', required: true, max: 40 },
        { key: 'url', label: 'URL', kind: 'url', required: true }
      ]
    },
    { key: 'contactEmail', label: 'Contact email', kind: 'text', max: 120 },
    { key: 'order', label: 'Order', kind: 'number', min: 0, max: 999 }
  ]
};
