export const sceneStyles = `            * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
            body, html { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background-color: #d5dde6; user-select: none; -webkit-user-select: none; }
            #canvas-container { width: 100%; height: 100%; cursor: grab; }
            #canvas-container:active { cursor: grabbing; }

            /* True Progressive Optical Frost Blur Overlays (No opaque white wash!) */
            .frost-blur-top {
              position: absolute;
              top: 0;
              left: 0;
              right: 0;
              height: 120px;
              pointer-events: none;
              backdrop-filter: blur(22px);
              -webkit-backdrop-filter: blur(22px);
              background: linear-gradient(to bottom, rgba(255, 255, 255, 0.35) 0%, rgba(255, 255, 255, 0.12) 45%, rgba(255, 255, 255, 0) 100%);
              mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0.85) 35%, rgba(0, 0, 0, 0.25) 75%, transparent 100%);
              -webkit-mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0.85) 35%, rgba(0, 0, 0, 0.25) 75%, transparent 100%);
              z-index: 10;
            }
            .frost-blur-bottom {
              position: absolute;
              bottom: 0;
              left: 0;
              right: 0;
              height: 220px;
              pointer-events: none;
              backdrop-filter: blur(24px);
              -webkit-backdrop-filter: blur(24px);
              background: linear-gradient(to top, rgba(255, 255, 255, 0.45) 0%, rgba(255, 255, 255, 0.2) 48%, rgba(255, 255, 255, 0) 100%);
              mask-image: linear-gradient(to top, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0.9) 45%, rgba(0, 0, 0, 0.3) 78%, transparent 100%);
              -webkit-mask-image: linear-gradient(to top, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0.9) 45%, rgba(0, 0, 0, 0.3) 78%, transparent 100%);
              z-index: 10;
            }
`;
