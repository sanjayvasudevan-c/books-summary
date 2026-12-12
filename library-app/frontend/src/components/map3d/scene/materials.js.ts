export const materialsJs = (): string => `              const container = document.getElementById('canvas-container');

              const scene = new THREE.Scene();
              scene.background = new THREE.Color(0xd5dde6);

              const aspect = window.innerWidth / window.innerHeight;
              let viewSize = 14.5;

              const camera = new THREE.OrthographicCamera(
                -viewSize * aspect,
                viewSize * aspect,
                viewSize,
                -viewSize,
                1,
                1000
              );

              // Standard Isometric Camera Angle
              const roomCenter = new THREE.Vector3(11.0, 1.2, 11.0);
              const isoOffset = new THREE.Vector3(-24, 27, 24);
              const cameraTarget = roomCenter.clone();
              camera.position.copy(cameraTarget).add(isoOffset);
              camera.lookAt(cameraTarget);

              const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
              renderer.setSize(window.innerWidth, window.innerHeight);
              renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
              renderer.shadowMap.enabled = true;
              renderer.shadowMap.type = THREE.PCFSoftShadowMap;
              container.appendChild(renderer.domElement);

              // -------------------------------------------------------------
              // BALANCED LIGHTING - PREVENTS OVEREXPOSURE & ENHANCES SHADOWS
              // -------------------------------------------------------------
              const ambientLight = new THREE.AmbientLight(0xe2e8f0, 0.45);
              scene.add(ambientLight);

              const dirLight = new THREE.DirectionalLight(0xffffff, 0.85);
              dirLight.position.set(-24, 42, -14);
              dirLight.castShadow = true;
              dirLight.shadow.mapSize.width = 1024;
              dirLight.shadow.mapSize.height = 1024;
              dirLight.shadow.bias = -0.0006;
              scene.add(dirLight);

              const softFill = new THREE.DirectionalLight(0x94a3b8, 0.25);
              softFill.position.set(24, 25, 24);
              scene.add(softFill);

              // -------------------------------------------------------------
              // TONAL MATERIALS - HIGH CONTRAST & VISUAL SEPARATION
              // -------------------------------------------------------------
              // Hero Library Materials
              const whiteArchMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.05 });
              const wallMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5, metalness: 0.05 });
              const darkAccMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
              const tableTopMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
              const metalLegMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 });
              const chairShellMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
              const chairLegMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
              const screenGlowMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, emissive: 0x0284c7, emissiveIntensity: 0.4 });

              // Modular Classroom Props: Pale, desaturated, soft architectural concrete
              // (Muted and pale so the central library pops vividly!)
              const roomSlabMat = new THREE.MeshStandardMaterial({ color: 0xc8d1da, roughness: 0.9 });       // Soft muted concrete plinth
              const roomFloorMat = new THREE.MeshStandardMaterial({ color: 0xe6ebf0, roughness: 0.85 });     // Pale matte floor
              const roomWallMat = new THREE.MeshStandardMaterial({ color: 0xd4dbe2, roughness: 0.8 });       // Soft pale stone wall
              const wallCopingMat = new THREE.MeshStandardMaterial({ color: 0xbac5d0, roughness: 0.75 });    // Subtle muted top coping
              const deskTopMat = new THREE.MeshStandardMaterial({ color: 0x9aa7b5, roughness: 0.8 });        // Soft desaturated desk surface
              const deskFrameMat = new THREE.MeshStandardMaterial({ color: 0x7c8a99, roughness: 0.8 });      // Subtle desaturated frame
              const benchMat = new THREE.MeshStandardMaterial({ color: 0x8e9ca8, roughness: 0.85 });         // Soft pale bench (not dark!)
              const chalkboardMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 });     // Muted matte slate chalkboard
              const boardFrameMat = new THREE.MeshStandardMaterial({ color: 0xbac5d0, roughness: 0.6 });     // Soft aluminum frame

              // Dark Paved Campus Corridor / Pathway (Significantly darker than the rest!)
              const pathwayMat = new THREE.MeshStandardMaterial({
                color: 0x242e3d, // Deep dark slate/asphalt
                roughness: 0.85,
                metalness: 0.1
              });
              const curbMat = new THREE.MeshStandardMaterial({
                color: 0x111827, // Dark slate curb edges
                roughness: 0.9
              });
              const pathMarkingMat = new THREE.MeshStandardMaterial({
                color: 0x475569, // Paver cross divider lines
                roughness: 0.7
              });

              const roomW = 22.0;
              const roomD = 22.0;

`;
