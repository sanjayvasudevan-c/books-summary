import fs from 'fs';
import path from 'path';
import { buildSceneHtml, SceneParams } from '../scene/buildSceneHtml';
import { layoutFixture } from './__fixtures__/layout.fixture';

const dir = path.join(__dirname, '__golden__');

const cases: Record<string, SceneParams> = {
  'scene.html': {
    layout: layoutFixture,
    initialSelectedShelfId: 'SH-CS-1',
    initialArrowShelfId: 'SH-CS-2',
    hideLibrarian: false,
    logoDataUri: 'data:image/png;base64,TEST'
  },
  'scene.alt.html': {
    layout: layoutFixture,
    initialSelectedShelfId: null,
    initialArrowShelfId: null,
    hideLibrarian: true,
    logoDataUri: 'data:image/png;base64,TEST'
  }
};

describe('buildSceneHtml golden', () => {
  for (const [file, params] of Object.entries(cases)) {
    it(`is byte-identical to ${file}`, () => {
      const out = buildSceneHtml(params);
      const golden = path.join(dir, file);
      // First run only: record the golden. Reviewed and committed; never regenerated automatically after that.
      if (!fs.existsSync(golden)) fs.writeFileSync(golden, out);
      expect(out).toBe(fs.readFileSync(golden, 'utf8'));
    });
  }

  it('keeps the three.js r128 CDN script tag', () => {
    const out = buildSceneHtml(cases['scene.html']);
    expect(out).toContain('<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>');
  });
});
