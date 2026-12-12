import type { SceneParams } from './buildSceneHtml';

export const libraryFurnishingsJs = (p: SceneParams): string => `              // =============================================================
              // EAST WALL BOOKSHELVES (Mounted along East wall, leaving top-right open)
              // =============================================================
              const eastShelfDepth = 0.8;
              const eastShelfZStart = 7.5;
              const eastShelfZEnd = 21.0;
              const eastShelfZLen = eastShelfZEnd - eastShelfZStart; // 13.5m length
              const eastBayCount = 4;
              const eastBayWidth = eastShelfZLen / eastBayCount;

              // Crown molding for East shelves
              const eastCrown = new THREE.Mesh(
                new THREE.BoxGeometry(eastShelfDepth + 0.1, 0.28, eastShelfZLen + 0.1),
                whiteArchMat
              );
              eastCrown.position.set(roomW - eastShelfDepth / 2, shelfHeight + 0.14, (eastShelfZStart + eastShelfZEnd) / 2);
              eastCrown.castShadow = true;
              scene.add(eastCrown);

              // Baseboard for East shelves
              const eastBase = new THREE.Mesh(
                new THREE.BoxGeometry(eastShelfDepth + 0.08, 0.18, eastShelfZLen),
                whiteArchMat
              );
              eastBase.position.set(roomW - eastShelfDepth / 2, 0.09, (eastShelfZStart + eastShelfZEnd) / 2);
              scene.add(eastBase);

              for (let eIdx = 0; eIdx < eastBayCount; eIdx++) {
                const bayCenterZ = eastShelfZStart + (eIdx + 0.5) * eastBayWidth;
                const bayId = 'SH-EST-' + (eIdx + 1);

                // Vertical divider posts
                const postZ = eastShelfZStart + eIdx * eastBayWidth;
                const postMesh = new THREE.Mesh(new THREE.BoxGeometry(eastShelfDepth, shelfHeight, 0.1), whiteArchMat);
                postMesh.position.set(roomW - eastShelfDepth / 2, shelfHeight / 2, postZ);
                scene.add(postMesh);

                // 5 shelf tiers with colorful books
                for (let r = 1; r <= numRows; r++) {
                  const tierY = r * rowHeight;
                  const shelfPlank = new THREE.Mesh(new THREE.BoxGeometry(eastShelfDepth, 0.06, eastBayWidth), whiteArchMat);
                  shelfPlank.position.set(roomW - eastShelfDepth / 2, tierY, bayCenterZ);
                  scene.add(shelfPlank);

                  // Book spines along Z
                  const bookZSpan = eastBayWidth - 0.24;
                  const bookCount = Math.floor(bookZSpan / 0.11);
                  for (let bi = 0; bi < bookCount; bi++) {
                    const bz = bayCenterZ - bookZSpan / 2 + (bi + 0.5) * 0.11;
                    const bColor = bookColors[(eIdx * 5 + r * 3 + bi) % bookColors.length];
                    const bMat = new THREE.MeshStandardMaterial({ color: bColor, roughness: 0.6 });
                    const bH = rowHeight * (0.62 + ((bi * 7) % 5) * 0.06);
                    const bThick = 0.08;
                    const bDepth = eastShelfDepth * 0.72;

                    const bookMesh = new THREE.Mesh(new THREE.BoxGeometry(bDepth, bH, bThick), bMat);
                    bookMesh.position.set(roomW - eastShelfDepth / 2, tierY - rowHeight + bH / 2 + 0.04, bz);
                    bookMesh.castShadow = true;
                    scene.add(bookMesh);
                  }
                }

                // Interactive bay target
                const bayBox = new THREE.Mesh(
                  new THREE.BoxGeometry(eastShelfDepth + 0.2, shelfHeight, eastBayWidth),
                  new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.0 })
                );
                bayBox.position.set(roomW - eastShelfDepth / 2, shelfHeight / 2, bayCenterZ);
                bayBox.userData = { shelfId: bayId, category: 'General Reference', aisle: 'East Wall', title: 'East Stacks ' + (eIdx + 1) };
                scene.add(bayBox);
                interactiveBays.push(bayBox);
                bayMeshesMap[bayId] = bayBox;
              }

              // Final end post
              const endPost = new THREE.Mesh(new THREE.BoxGeometry(eastShelfDepth, shelfHeight, 0.1), whiteArchMat);
              endPost.position.set(roomW - eastShelfDepth / 2, shelfHeight / 2, eastShelfZEnd);
              scene.add(endPost);

              // =============================================================
              // CUSTOM INSTITUTIONAL WALL LOGO PLAQUE & GALLERY DOWNLIGHT
              // (East Feature Wall: x = 21.94, y = 3.0, z = 3.8, facing into library)
              // =============================================================
              const logoGroup = new THREE.Group();
              const logoAspect = 327 / 227;
              const logoW = 3.2;
              const logoH = logoW / logoAspect;
              const logoZ = 3.8;
              const logoY = 3.0;

              // 1. Architectural Backing Plaque (Stately matte dark slate frame)
              const plaqueFrameMat = new THREE.MeshStandardMaterial({
                color: 0x1e293b,
                roughness: 0.6,
                metalness: 0.2
              });
              const plaqueFrame = new THREE.Mesh(
                new THREE.BoxGeometry(0.06, logoH + 0.22, logoW + 0.22),
                plaqueFrameMat
              );
              plaqueFrame.position.set(roomW - 0.03, logoY, logoZ);
              plaqueFrame.castShadow = true;
              plaqueFrame.receiveShadow = true;
              logoGroup.add(plaqueFrame);

              // 2. Beveled Inset Rim
              const plaqueRimMat = new THREE.MeshStandardMaterial({
                color: 0xe2e8f0,
                roughness: 0.3,
                metalness: 0.4
              });
              const plaqueRim = new THREE.Mesh(
                new THREE.BoxGeometry(0.065, logoH + 0.08, logoW + 0.08),
                plaqueRimMat
              );
              plaqueRim.position.set(roomW - 0.035, logoY, logoZ);
              logoGroup.add(plaqueRim);

              // 3. High-Resolution Texture Plane
              const logoTexLoader = new THREE.TextureLoader();
              const logoTexture = logoTexLoader.load(customLogoUri, () => {
                renderer.render(scene, camera);
              });
              logoTexture.anisotropy = 8;
              logoTexture.generateMipmaps = true;
              logoTexture.minFilter = THREE.LinearMipmapLinearFilter;
              logoTexture.magFilter = THREE.LinearFilter;

              const logoMeshMat = new THREE.MeshStandardMaterial({
                map: logoTexture,
                roughness: 0.4,
                metalness: 0.05
              });
              const logoMesh = new THREE.Mesh(
                new THREE.PlaneGeometry(logoW, logoH),
                logoMeshMat
              );
              logoMesh.position.set(roomW - 0.07, logoY, logoZ);
              logoMesh.rotation.y = -Math.PI / 2;
              logoGroup.add(logoMesh);

              // 4. Modern Architectural Gallery Sconce Light
              const sconceMat = new THREE.MeshStandardMaterial({
                color: 0x0f172a,
                roughness: 0.5,
                metalness: 0.5
              });
              const sconceBar = new THREE.Mesh(
                new THREE.BoxGeometry(0.12, 0.06, logoW * 0.75),
                sconceMat
              );
              sconceBar.position.set(roomW - 0.22, logoY + logoH / 2 + 0.25, logoZ);
              logoGroup.add(sconceBar);

              [-logoW * 0.25, logoW * 0.25].forEach((armZ) => {
                const arm = new THREE.Mesh(
                  new THREE.BoxGeometry(0.22, 0.04, 0.04),
                  sconceMat
                );
                arm.position.set(roomW - 0.11, logoY + logoH / 2 + 0.25, logoZ + armZ);
                logoGroup.add(arm);
              });

              // Soft Warm Gallery Accent Light
              const logoAccentLight = new THREE.PointLight(0xfffaed, 0.6, 7.0);
              logoAccentLight.position.set(roomW - 0.45, logoY + logoH / 2 + 0.22, logoZ);
              logoGroup.add(logoAccentLight);

              scene.add(logoGroup);

              // =============================================================
              // VIRTUAL LIBRARIAN CONSULTATION DESK & PASTEL RED FLOATING ARROW
              // (Top-Right Zone: x = 18.0, z = 3.6, facing into library)
              // =============================================================
              const librarianInteractiveMeshes = [];
              const librarianGroup = new THREE.Group();
              librarianGroup.position.set(18.0, 0, 3.6);
              librarianGroup.rotation.y = -Math.PI / 2; // Facing straight West (-X) towards the left wall & entrance
              librarianGroup.userData = { type: 'librarian' };

              // Consultation Desk Counter
              const libDeskMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
              const libDeskWood = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5 });
              const libTop = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 1.2), libDeskMat);
              libTop.position.set(0, 0.95, 0);
              libTop.userData = { type: 'librarian' };
              librarianGroup.add(libTop);
              librarianInteractiveMeshes.push(libTop);

              // Desk Legs
              [
                [-1.05, 0.45, -0.5], [1.05, 0.45, -0.5],
                [-1.05, 0.45, 0.5], [1.05, 0.45, 0.5]
              ].forEach(([lx, ly, lz]) => {
                const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.08), libDeskWood);
                leg.position.set(lx, ly, lz);
                leg.userData = { type: 'librarian' };
                librarianGroup.add(leg);
                librarianInteractiveMeshes.push(leg);
              });

              // Modesty front privacy panel
              const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.65, 0.04), libDeskWood);
              frontPanel.position.set(0, 0.5, 0.5);
              frontPanel.userData = { type: 'librarian' };
              librarianGroup.add(frontPanel);
              librarianInteractiveMeshes.push(frontPanel);

              // Laptop & catalog console
              const laptopBase = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.02, 0.32), darkAccMat);
              laptopBase.position.set(0, 1.01, 0.05);
              laptopBase.userData = { type: 'librarian' };
              librarianGroup.add(laptopBase);
              librarianInteractiveMeshes.push(laptopBase);

              const laptopScreen = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, 0.02), darkAccMat);
              laptopScreen.position.set(0, 1.15, -0.1);
              laptopScreen.rotation.x = 0.2;
              laptopScreen.userData = { type: 'librarian' };
              librarianGroup.add(laptopScreen);
              librarianInteractiveMeshes.push(laptopScreen);

              // Virtual Librarian Character (Seated behind desk at z = -0.6)
              const skinMat = new THREE.MeshStandardMaterial({ color: 0xfcd34d, roughness: 0.6 });
              const clothMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
              const hairMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });

              // Torso
              const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 0.35), clothMat);
              torso.position.set(0, 1.05, -0.55);
              torso.userData = { type: 'librarian' };
              librarianGroup.add(torso);
              librarianInteractiveMeshes.push(torso);

              // Head
              const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.32), skinMat);
              head.position.set(0, 1.55, -0.55);
              head.userData = { type: 'librarian' };
              librarianGroup.add(head);
              librarianInteractiveMeshes.push(head);

              // Hair
              const hair = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.34), hairMat);
              hair.position.set(0, 1.74, -0.56);
              hair.userData = { type: 'librarian' };
              librarianGroup.add(hair);
              librarianInteractiveMeshes.push(hair);

              // Arms resting on desk
              const armLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.45), clothMat);
              armLeft.position.set(-0.32, 1.05, -0.3);
              armLeft.userData = { type: 'librarian' };
              librarianGroup.add(armLeft);
              librarianInteractiveMeshes.push(armLeft);

              const armRight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.45), clothMat);
              armRight.position.set(0.32, 1.05, -0.3);
              armRight.userData = { type: 'librarian' };
              librarianGroup.add(armRight);
              librarianInteractiveMeshes.push(armRight);

              // BIG PASTEL RED FLOATING ARROW (Bobbing & rotating above librarian)
              const pastelRedMat = new THREE.MeshStandardMaterial({
                color: 0xf87171,
                roughness: 0.2,
                emissive: 0x7f1d1d,
                emissiveIntensity: 0.4
              });

              const librarianArrowGroup = new THREE.Group();
              librarianArrowGroup.position.set(0, 3.2, -0.55);

              // Arrow Shaft
              const arrowShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.65, 16), pastelRedMat);
              arrowShaft.position.y = 0.5;
              arrowShaft.userData = { type: 'librarian' };
              librarianArrowGroup.add(arrowShaft);
              librarianInteractiveMeshes.push(arrowShaft);

              // Arrow Head Pointing Down
              const arrowHead = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.65, 16), pastelRedMat);
              arrowHead.position.y = 0;
              arrowHead.rotation.x = Math.PI; // Point downwards towards the librarian
              arrowHead.userData = { type: 'librarian' };
              librarianArrowGroup.add(arrowHead);
              librarianInteractiveMeshes.push(arrowHead);

              librarianGroup.add(librarianArrowGroup);
              if (!${p.hideLibrarian}) {
                scene.add(librarianGroup);
              }

              // HIGH-CONTRAST BRIGHT 3D RESHELVE GUIDE ARROW (Visible even with blurry vision)
              const guideArrowGroup = new THREE.Group();
              const guideArrowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
              const guideGlowMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
              const guideShaft = new THREE.Mesh(
                new THREE.CylinderGeometry(0.28, 0.28, 1.3, 18),
                guideArrowMat
              );
              guideShaft.position.y = 1.15;
              guideArrowGroup.add(guideShaft);

              const guideHead = new THREE.Mesh(
                new THREE.ConeGeometry(0.78, 1.25, 18),
                guideGlowMat
              );
              guideHead.position.y = 0.15;
              guideHead.rotation.x = Math.PI;
              guideArrowGroup.add(guideHead);

              guideArrowGroup.visible = false;
              scene.add(guideArrowGroup);

              function pointArrowAtShelf(targetId) {
                if (!targetId || !bayMeshesMap[targetId]) {
                  guideArrowGroup.visible = false;
                  return;
                }
                const pos = bayMeshesMap[targetId].position;
                guideArrowGroup.position.set(pos.x, 5.6, pos.z);
                guideArrowGroup.visible = true;
              }
              pointArrowAtShelf(${JSON.stringify(p.initialArrowShelfId)});

`;
