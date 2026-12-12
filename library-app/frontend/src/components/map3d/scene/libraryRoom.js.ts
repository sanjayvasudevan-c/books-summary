export const libraryRoomJs = (): string => `              // -------------------------------------------------------------
              // 3. HERO LIBRARY: ELEVATED WHITE SLAB & VIVID POWDER-BLUE TILES
              // -------------------------------------------------------------
              const plinthGeo = new THREE.BoxGeometry(roomW + 0.6, 0.6, roomD + 0.6);
              const plinth = new THREE.Mesh(plinthGeo, whiteArchMat);
              plinth.position.set(roomW / 2, -0.3, roomD / 2);
              plinth.receiveShadow = true;
              scene.add(plinth);

              const floorGeo = new THREE.PlaneGeometry(roomW, roomD);
              const floorMat = new THREE.MeshStandardMaterial({
                color: 0x7eb5f0, // Hero vivid powder-blue floor (library pops!)
                roughness: 0.5,
                metalness: 0.05
              });
              const floor = new THREE.Mesh(floorGeo, floorMat);
              floor.rotation.x = -Math.PI / 2;
              floor.position.set(roomW / 2, 0.01, roomD / 2);
              floor.receiveShadow = true;
              scene.add(floor);

              const tileGrid = new THREE.GridHelper(roomW, 14, 0xffffff, 0xcbe1fd);
              tileGrid.position.set(roomW / 2, 0.02, roomD / 2);
              scene.add(tileGrid);

              // -------------------------------------------------------------
              // 4. CUTAWAY WALLS & ENTRANCE DOORWAY
              // -------------------------------------------------------------
              const wallHeight = 5.2;
              const wallThick = 0.5;

              // North Wall (Behind Bookshelf)
              const wallNorthGeo = new THREE.BoxGeometry(roomW + wallThick, wallHeight, wallThick);
              const wallNorth = new THREE.Mesh(wallNorthGeo, wallMat);
              wallNorth.position.set(roomW / 2, wallHeight / 2, -wallThick / 2);
              wallNorth.castShadow = true;
              wallNorth.receiveShadow = true;
              scene.add(wallNorth);

              // West Wall with Entrance Doorway opening onto the parallel corridor
              const wallWest1Geo = new THREE.BoxGeometry(wallThick, wallHeight, 6.0);
              const wallWest1 = new THREE.Mesh(wallWest1Geo, wallMat);
              wallWest1.position.set(-wallThick / 2, wallHeight / 2, 3.0);
              scene.add(wallWest1);

              const wallWestDoorTopGeo = new THREE.BoxGeometry(wallThick, wallHeight - 3.2, 3.2);
              const wallWestDoorTop = new THREE.Mesh(wallWestDoorTopGeo, wallMat);
              wallWestDoorTop.position.set(-wallThick / 2, 3.2 + (wallHeight - 3.2) / 2, 7.6);
              scene.add(wallWestDoorTop);

              const wallWest2Geo = new THREE.BoxGeometry(wallThick, wallHeight, roomD - 9.2);
              const wallWest2 = new THREE.Mesh(wallWest2Geo, wallMat);
              wallWest2.position.set(-wallThick / 2, wallHeight / 2, 9.2 + (roomD - 9.2) / 2);
              scene.add(wallWest2);

              // Clean white door frame
              const doorFrameMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 });
              const doorLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.2, 0.12), doorFrameMat);
              doorLeft.position.set(0.06, 1.6, 6.0);
              scene.add(doorLeft);

              const doorRight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.2, 0.12), doorFrameMat);
              doorRight.position.set(0.06, 1.6, 9.2);
              scene.add(doorRight);

              const doorTop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 3.2), doorFrameMat);
              doorTop.position.set(0.06, 3.2, 7.6);
              scene.add(doorTop);

              // East Wall (Right Wall - matching architectural wall color)
              const wallEastGeo = new THREE.BoxGeometry(wallThick, wallHeight, roomD + wallThick);
              const wallEast = new THREE.Mesh(wallEastGeo, wallMat);
              wallEast.position.set(roomW + wallThick / 2, wallHeight / 2, roomD / 2);
              wallEast.castShadow = true;
              wallEast.receiveShadow = true;
              scene.add(wallEast);

              // -------------------------------------------------------------
              // 5. CONTINUOUS OPEN WALL BOOKSHELF
              // -------------------------------------------------------------
              const interactiveBays = [];
              const bayMeshesMap = {};

              const bookColors = [
                0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xf97316,
                0x8b5cf6, 0x06b6d4, 0x1e3a8a, 0xf8fafc, 0xb91c1c
              ];

              const shelfBays = layoutData.items.filter(it => it.type === 'shelf');
              const shelfDepth = 0.9;
              const shelfHeight = 4.4;
              const numRows = 5;
              const rowHeight = shelfHeight / numRows;

              const crownGeo = new THREE.BoxGeometry(roomW, 0.28, shelfDepth + 0.15);
              const crown = new THREE.Mesh(crownGeo, whiteArchMat);
              crown.position.set(roomW / 2, shelfHeight + 0.14, shelfDepth / 2);
              crown.castShadow = true;
              scene.add(crown);

              const baseGeo = new THREE.BoxGeometry(roomW, 0.18, shelfDepth + 0.1);
              const base = new THREE.Mesh(baseGeo, whiteArchMat);
              base.position.set(roomW / 2, 0.09, shelfDepth / 2);
              scene.add(base);

              shelfBays.forEach((bay, bIndex) => {
                const bayGroup = new THREE.Group();
                bayGroup.position.set(bay.x, 0, shelfDepth / 2);

                const bayWidth = bay.w || 2.6;
                const isSelected = bay.shelfId === initiallySelectedShelfId;

                const postGeo = new THREE.BoxGeometry(0.1, shelfHeight, shelfDepth);
                const leftPost = new THREE.Mesh(postGeo, whiteArchMat);
                leftPost.position.set(-bayWidth / 2, shelfHeight / 2, 0);
                bayGroup.add(leftPost);

                const rightPost = new THREE.Mesh(postGeo, whiteArchMat);
                rightPost.position.set(bayWidth / 2, shelfHeight / 2, 0);
                bayGroup.add(rightPost);

                const backboardGeo = new THREE.BoxGeometry(bayWidth, shelfHeight, 0.06);
                const backboard = new THREE.Mesh(backboardGeo, whiteArchMat);
                backboard.position.set(0, shelfHeight / 2, -shelfDepth / 2 + 0.03);
                bayGroup.add(backboard);

                for (let r = 0; r < numRows; r++) {
                  const plankY = 0.18 + r * rowHeight;

                  const plankGeo = new THREE.BoxGeometry(bayWidth - 0.02, 0.08, shelfDepth - 0.04);
                  const plank = new THREE.Mesh(plankGeo, whiteArchMat);
                  plank.position.set(0, plankY, 0);
                  bayGroup.add(plank);

                  const booksInRow = 14;
                  const bookSlotWidth = (bayWidth - 0.24) / booksInRow;
                  const startX = -bayWidth / 2 + 0.14 + bookSlotWidth / 2;

                  for (let b = 0; b < booksInRow; b++) {
                    const seed = (bIndex * 37 + r * 19 + b * 7);
                    const bookColor = bookColors[seed % bookColors.length];
                    const bHeight = (rowHeight * 0.65) + ((seed % 5) * 0.035);
                    const bThickness = bookSlotWidth * 0.88;
                    const bDepth = shelfDepth * 0.68 + ((seed % 3) * 0.03);

                    const bookGeo = new THREE.BoxGeometry(bThickness, bHeight, bDepth);
                    const bookMat = new THREE.MeshStandardMaterial({
                      color: bookColor,
                      roughness: 0.6,
                      metalness: 0.05
                    });
                    const bookMesh = new THREE.Mesh(bookGeo, bookMat);
                    bookMesh.position.set(
                      startX + b * bookSlotWidth,
                      plankY + 0.04 + bHeight / 2,
                      0.04
                    );
                    bookMesh.castShadow = true;
                    bayGroup.add(bookMesh);
                  }
                }

                // Interactive target hit box
                const hitGeo = new THREE.BoxGeometry(bayWidth, shelfHeight + 0.3, shelfDepth + 0.3);
                const hitMat = new THREE.MeshBasicMaterial({
                  color: 0x0284c7,
                  transparent: true,
                  opacity: isSelected ? 0.25 : 0.0
                });
                const hitMesh = new THREE.Mesh(hitGeo, hitMat);
                hitMesh.position.set(0, shelfHeight / 2, 0);
                hitMesh.userData = bay;
                bayGroup.add(hitMesh);

                interactiveBays.push(hitMesh);
                bayMeshesMap[bay.shelfId] = hitMesh;

                scene.add(bayGroup);
              });

              // -------------------------------------------------------------
              // 6. LIBRARY STUDY TABLES & WORK COUNTERS
              // -------------------------------------------------------------
              function createChair() {
                const chairGroup = new THREE.Group();
                const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.52), chairShellMat);
                seat.position.y = 0.58;
                seat.castShadow = true;
                chairGroup.add(seat);

                const back = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.45, 0.05), chairShellMat);
                back.position.set(0, 0.88, -0.23);
                back.castShadow = true;
                chairGroup.add(back);

                [
                  [-0.22, 0.29, -0.22], [0.22, 0.29, -0.22],
                  [-0.22, 0.29, 0.22], [0.22, 0.29, 0.22]
                ].forEach(([lx, ly, lz]) => {
                  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.58, 0.04), chairLegMat);
                  leg.position.set(lx, ly, lz);
                  leg.castShadow = true;
                  chairGroup.add(leg);
                });
                return chairGroup;
              }

              function createStudyTable(x, z) {
                const group = new THREE.Group();
                group.position.set(x, 0, z);

                const tableTop = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.1, 2.2), tableTopMat);
                tableTop.position.y = 0.95;
                tableTop.castShadow = true;
                tableTop.receiveShadow = true;
                group.add(tableTop);

                [
                  [-1.7, 0.45, -1.0], [1.7, 0.45, -1.0],
                  [-1.7, 0.45, 1.0], [1.7, 0.45, 1.0]
                ].forEach(([lx, ly, lz]) => {
                  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.08), metalLegMat);
                  leg.position.set(lx, ly, lz);
                  leg.castShadow = true;
                  group.add(leg);
                });

                [
                  [-0.8, -1.6, 0], [0.8, -1.6, 0],
                  [-0.8, 1.6, Math.PI], [0.8, 1.6, Math.PI]
                ].forEach(([cx, cz, rotY]) => {
                  const chair = createChair();
                  chair.position.set(cx, 0, cz);
                  chair.rotation.y = rotY;
                  group.add(chair);
                });

                scene.add(group);
              }

              createStudyTable(5.5, 6.5);
              createStudyTable(5.5, 11.5);
              createStudyTable(5.5, 16.5);

              createStudyTable(11.5, 9.5);
              createStudyTable(11.5, 14.5);
              createStudyTable(11.5, 19.5);

`;
