export const campusJs = (): string => `              // -------------------------------------------------------------
              // 1. CAMPUS CORRIDOR NETWORK WITH NATURAL CLASSROOM BRANCHES
              // -------------------------------------------------------------
              // Helper: creates a dark paved pathway segment with side curbs
              function createPathway(cx, cz, w, len, isHorizontal = false) {
                const pGeo = new THREE.PlaneGeometry(isHorizontal ? len : w, isHorizontal ? w : len);
                const pMesh = new THREE.Mesh(pGeo, pathwayMat);
                pMesh.rotation.x = -Math.PI / 2;
                pMesh.position.set(cx, 0.015, cz);
                pMesh.receiveShadow = true;
                scene.add(pMesh);

                const curbW = 0.14;
                const curbH = 0.12;

                if (isHorizontal) {
                  const topCurb = new THREE.Mesh(new THREE.BoxGeometry(len, curbH, curbW), curbMat);
                  topCurb.position.set(cx, curbH / 2 + 0.01, cz - w / 2 + curbW / 2);
                  scene.add(topCurb);

                  const botCurb = new THREE.Mesh(new THREE.BoxGeometry(len, curbH, curbW), curbMat);
                  botCurb.position.set(cx, curbH / 2 + 0.01, cz + w / 2 - curbW / 2);
                  scene.add(botCurb);
                } else {
                  const lCurb = new THREE.Mesh(new THREE.BoxGeometry(curbW, curbH, len), curbMat);
                  lCurb.position.set(cx - w / 2 + curbW / 2, curbH / 2 + 0.01, cz);
                  scene.add(lCurb);

                  const rCurb = new THREE.Mesh(new THREE.BoxGeometry(curbW, curbH, len), curbMat);
                  rCurb.position.set(cx + w / 2 - curbW / 2, curbH / 2 + 0.01, cz);
                  scene.add(rCurb);
                }
              }

              // A. Main West Corridor along library entrance (length 56m, width 3.6m)
              const corrWidth = 3.6;
              const corrZStart = -18.0;
              const corrZEnd = 38.0;
              const corrZLen = corrZEnd - corrZStart;
              const corrCenterX = -corrWidth / 2 - 0.1;
              const corrCenterZ = (corrZStart + corrZEnd) / 2;

              createPathway(corrCenterX, corrCenterZ, corrWidth, corrZLen, false);

              // Paved cross stripes along Main West corridor every 4 meters
              for (let pz = corrZStart + 2; pz < corrZEnd; pz += 4) {
                const stripe = new THREE.Mesh(new THREE.PlaneGeometry(corrWidth - 0.35, 0.12), pathMarkingMat);
                stripe.rotation.x = -Math.PI / 2;
                stripe.position.set(corrCenterX, 0.02, pz);
                scene.add(stripe);
              }

              // B. 5 West Branches connecting Main Corridor directly into West Classrooms
              // Classroom 100 entrance branch
              createPathway(-5.0, -15.5, 2.4, 2.6, true);
              // Classroom 101 entrance branch
              createPathway(-5.0, -4.0, 2.4, 2.6, true);
              // Classroom 102 entrance branch (Directly opposite library door!)
              createPathway(-5.0, 7.5, 2.8, 2.6, true);
              // Classroom 103 entrance branch
              createPathway(-5.0, 19.0, 2.4, 2.6, true);
              // Classroom 104 entrance branch
              createPathway(-5.0, 30.5, 2.4, 2.6, true);

              // C. North Cross-Corridor & Branches into North Classrooms
              // Horizontal breezeway along North of library
              createPathway(12.0, -1.0, 2.4, 24.6, true);
              // North branch into Classroom 201
              createPathway(5.5, -3.2, 2.2, 2.0, false);
              // North branch into Classroom 202
              createPathway(16.5, -3.2, 2.2, 2.0, false);
              // North walkway heading up to Classrooms 203 & 204
              createPathway(11.0, -9.5, 2.4, 14.0, false);
              createPathway(11.0, -15.5, 2.2, 7.5, true);

              // D. East Perimeter Walkway & Branches into East Labs
              createPathway(23.5, 15.4, 2.4, 33.2, false);
              createPathway(25.8, -4.0, 2.2, 2.4, true);  // into East Lab 300
              createPathway(25.8, 7.5, 2.2, 2.4, true);   // into East Lab 301
              createPathway(25.8, 19.0, 2.2, 2.4, true);  // into East Lab 302
              createPathway(25.8, 30.5, 2.2, 2.4, true);  // into East Lab 303

              // E. South Courtyard Promenade & Branches into South Pavilions
              createPathway(11.65, 23.5, 2.4, 23.7, true);
              createPathway(5.5, 25.8, 2.2, 2.4, false);   // into South Pavilion 401
              createPathway(16.5, 25.8, 2.2, 2.4, false);  // into South Pavilion 402

              // -------------------------------------------------------------
              // 2. NEAT, GRID-ORGANIZED MONOCHROMATIC CLASSROOMS & ADJACENT BUILDINGS
              // -------------------------------------------------------------
              // Helper: Generates a perfectly square, organized classroom with desks in neat rows
              function createOrganizedClassroom(cx, cz, w, d) {
                const group = new THREE.Group();
                group.position.set(cx, 0, cz);

                // Base slab (pale muted concrete foundation)
                const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, d), roomSlabMat);
                slab.position.y = -0.15;
                slab.receiveShadow = true;
                group.add(slab);

                // Interior floor (pale matte floor)
                const flr = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roomFloorMat);
                flr.rotation.x = -Math.PI / 2;
                flr.position.y = 0.01;
                flr.receiveShadow = true;
                group.add(flr);

                // Floor grid tiles
                const flrGrid = new THREE.GridHelper(Math.min(w, d), 6, 0xc8d1da, 0xdfe5ec);
                flrGrid.position.set(0, 0.015, 0);
                group.add(flrGrid);

                // Perimeter Walls (Pale stone with subtle coping rim on top)
                const wallH = 3.6;
                const bWall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, 0.25), roomWallMat);
                bWall.position.set(0, wallH / 2, -d / 2 + 0.125);
                bWall.castShadow = true;
                bWall.receiveShadow = true;
                group.add(bWall);

                const bWallCoping = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.12, 0.32), wallCopingMat);
                bWallCoping.position.set(0, wallH + 0.06, -d / 2 + 0.125);
                group.add(bWallCoping);

                const sWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, wallH, d), roomWallMat);
                sWall.position.set(-w / 2 + 0.125, wallH / 2, 0);
                sWall.castShadow = true;
                sWall.receiveShadow = true;
                group.add(sWall);

                const sWallCoping = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, d + 0.05), wallCopingMat);
                sWallCoping.position.set(-w / 2 + 0.125, wallH + 0.06, 0);
                group.add(sWallCoping);

                // Chalkboard centered on back wall with aluminum frame
                const boardBack = new THREE.Mesh(new THREE.BoxGeometry(w * 0.58, 1.36, 0.06), boardFrameMat);
                boardBack.position.set(0, 1.9, -d / 2 + 0.26);
                group.add(boardBack);

                const board = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 1.3, 0.04), chalkboardMat);
                board.position.set(0, 1.9, -d / 2 + 0.29);
                group.add(board);

                // Teacher Desk at front with subtle frame
                const tDeskTop = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.9), deskTopMat);
                tDeskTop.position.set(0, 0.8, -d * 0.25);
                tDeskTop.castShadow = true;
                group.add(tDeskTop);

                const tDeskBase = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.74, 0.84), deskFrameMat);
                tDeskBase.position.set(0, 0.37, -d * 0.25);
                tDeskBase.castShadow = true;
                group.add(tDeskBase);

                // Neat Rows & Columns of Student Desks and Benches (3 rows x 2 columns)
                const rows = 3;
                const cols = 2;
                const startZ = -d * 0.05;
                const rowSpacing = (d * 0.7) / rows;

                for (let r = 0; r < rows; r++) {
                  for (let c = 0; c < cols; c++) {
                    const dx = (c === 0 ? -w * 0.24 : w * 0.24);
                    const dz = startZ + r * rowSpacing;

                    // Student Desk top (pale muted slate)
                    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(w * 0.32, 0.06, 0.75), deskTopMat);
                    deskTop.position.set(dx, 0.74, dz);
                    deskTop.castShadow = true;
                    group.add(deskTop);

                    // Student Desk legs (subtle frame)
                    const deskLegs = new THREE.Mesh(new THREE.BoxGeometry(w * 0.3, 0.7, 0.7), deskFrameMat);
                    deskLegs.position.set(dx, 0.35, dz);
                    deskLegs.castShadow = true;
                    group.add(deskLegs);

                    // Attached Bench seat (soft pale bench - never heavy/dark!)
                    const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(w * 0.32, 0.05, 0.32), benchMat);
                    benchSeat.position.set(dx, 0.42, dz + 0.6);
                    benchSeat.castShadow = true;
                    group.add(benchSeat);

                    const benchLegs = new THREE.Mesh(new THREE.BoxGeometry(w * 0.3, 0.4, 0.28), deskFrameMat);
                    benchLegs.position.set(dx, 0.2, dz + 0.6);
                    benchLegs.castShadow = true;
                    group.add(benchLegs);
                  }
                }

                scene.add(group);
              }

              // Row 1: Organized Classrooms along the West Corridor
              // Placed directly across the corridor, running parallel along Z!
              const westRoomW = 11.0;
              const westRoomD = 10.0;
              const westRoomX = corrCenterX - corrWidth / 2 - westRoomW / 2 - 0.4;

              createOrganizedClassroom(westRoomX, -15.5, westRoomW, westRoomD); // Classroom 100 (Far North-West)
              createOrganizedClassroom(westRoomX, -4.0, westRoomW, westRoomD);  // Classroom 101 (North wing)
              createOrganizedClassroom(westRoomX, 7.5, westRoomW, westRoomD);   // Classroom 102 (Directly opposite library door!)
              createOrganizedClassroom(westRoomX, 19.0, westRoomW, westRoomD);  // Classroom 103 (South wing)
              createOrganizedClassroom(westRoomX, 30.5, westRoomW, westRoomD);  // Classroom 104 (Far South-West)

              // Row 2: Organized Classrooms behind the North Bookshelf Wall
              const northRoomW = 10.0;
              const northRoomD = 9.0;
              const northRoomZ = -northRoomD / 2 - 0.8;

              createOrganizedClassroom(5.5, northRoomZ, northRoomW, northRoomD);         // Classroom 201
              createOrganizedClassroom(16.5, northRoomZ, northRoomW, northRoomD);        // Classroom 202
              createOrganizedClassroom(5.5, northRoomZ - 10.5, northRoomW, northRoomD);  // Classroom 203 (Upper North)
              createOrganizedClassroom(16.5, northRoomZ - 10.5, northRoomW, northRoomD); // Classroom 204 (Upper North)

              // Row 3: Organized Labs along the East Perimeter
              createOrganizedClassroom(roomW + 6.0, -4.0, 10.0, 10.0);  // East Lab 300
              createOrganizedClassroom(roomW + 6.0, 7.5, 10.0, 10.0);   // East Lab 301
              createOrganizedClassroom(roomW + 6.0, 19.0, 10.0, 10.0);  // East Lab 302
              createOrganizedClassroom(roomW + 6.0, 30.5, 10.0, 10.0);  // East Lab 303

              // Row 4: Organized Study Pavilions along the South Courtyard
              createOrganizedClassroom(5.5, 30.5, 10.0, 9.0);   // South Pavilion 401
              createOrganizedClassroom(16.5, 30.5, 10.0, 9.0);  // South Pavilion 402

`;
