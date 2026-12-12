import { LayoutConfig } from '../../../types';
import { sceneStyles } from './styles';
import { materialsJs } from './materials.js';
import { campusJs } from './campus.js';
import { libraryRoomJs } from './libraryRoom.js';
import { libraryFurnishingsJs } from './libraryFurnishings.js';
import { interactionJs } from './interaction.js';

export interface SceneParams {
  layout: LayoutConfig;
  initialSelectedShelfId: string | null;
  initialArrowShelfId: string | null;
  hideLibrarian: boolean;
  logoDataUri: string;
}

export function buildSceneHtml(p: SceneParams): string {
  const serializedLayout = JSON.stringify(p.layout);
  const activeShelfId = p.initialSelectedShelfId ? JSON.stringify(p.initialSelectedShelfId) : 'null';

  return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
          <style>
${sceneStyles}          </style>
          <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
        </head>
        <body>
          <div class="frost-blur-top"></div>
          <div id="canvas-container"></div>
          <div class="frost-blur-bottom"></div>
          <script>
            (function() {
              const layoutData = ${serializedLayout};
              const initiallySelectedShelfId = ${activeShelfId};
              const customLogoUri = ${JSON.stringify(p.logoDataUri)};
${materialsJs()}${campusJs()}${libraryRoomJs()}${libraryFurnishingsJs(p)}${interactionJs()}          </script>
        </body>
      </html>
    `;
}
