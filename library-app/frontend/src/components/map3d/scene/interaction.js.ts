export const interactionJs = (): string => `              // =============================================================
              // MATHEMATICALLY TRUE SCREEN-SPACE PANNING (1:1 TRUE DRAG MATH)
              // =============================================================
              let isDragging = false;
              let hasMoved = false;
              let prevTouchX = 0;
              let prevTouchY = 0;
              let initialPinch = null;
              let initialViewSize = viewSize;

              const panSpeed = 0.024;
              const minZoom = 9.0;
              const maxZoom = 18.5;

              // Camera world basis vectors for true screen-to-world projection
              const camRight = new THREE.Vector3();
              const camUp = new THREE.Vector3();

              function updateCamera() {
                const currentAspect = window.innerWidth / window.innerHeight;
                camera.left = -viewSize * currentAspect;
                camera.right = viewSize * currentAspect;
                camera.top = viewSize;
                camera.bottom = -viewSize;
                camera.updateProjectionMatrix();

                camera.position.copy(cameraTarget).add(isoOffset);
                camera.lookAt(cameraTarget);
                camera.updateMatrixWorld();

                // Compute true camera screen axes projected onto the horizontal ground
                camRight.setFromMatrixColumn(camera.matrixWorld, 0); // Local X
                camRight.y = 0;
                camRight.normalize();

                camUp.setFromMatrixColumn(camera.matrixWorld, 1); // Local Y
                camUp.y = 0;
                camUp.normalize();
              }

              // Initial update
              updateCamera();

              function clampTarget() {
                const marginX = 14.0;
                const marginZ = 16.0;
                cameraTarget.x = Math.max(-marginX, Math.min(roomW + marginX, cameraTarget.x));
                cameraTarget.z = Math.max(-marginZ, Math.min(roomD + marginZ, cameraTarget.z));
              }

              // True screen-space translation:
              // Dragging finger right (dx > 0) moves the scene right -> target moves -camRight
              // Dragging finger up (dy < 0 in screen coords) moves the scene up -> target moves -camUp
              function applyScreenDelta(dx, dy) {
                const factor = (viewSize / 16.0) * panSpeed;
                cameraTarget.addScaledVector(camRight, -dx * factor);
                cameraTarget.addScaledVector(camUp, dy * factor);
                clampTarget();
                updateCamera();
              }

              const raycaster = new THREE.Raycaster();
              const pointer = new THREE.Vector2();

              function handleItemClick(clientX, clientY) {
                pointer.x = (clientX / window.innerWidth) * 2 - 1;
                pointer.y = -(clientY / window.innerHeight) * 2 + 1;

                raycaster.setFromCamera(pointer, camera);
                const allInteractive = [...interactiveBays, ...librarianInteractiveMeshes];
                const intersects = raycaster.intersectObjects(allInteractive, true);

                if (intersects.length > 0) {
                  let hitObj = intersects[0].object;
                  // Traverse up to find userData
                  while (hitObj && !hitObj.userData?.shelfId && hitObj.userData?.type !== 'librarian' && hitObj.parent) {
                    hitObj = hitObj.parent;
                  }

                  const uData = hitObj ? hitObj.userData : null;

                  if (uData && uData.type === 'librarian') {
                    const message = JSON.stringify({ type: 'LIBRARIAN_SELECTED' });
                    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
                      window.ReactNativeWebView.postMessage(message);
                    }
                    if (window.parent) {
                      window.parent.postMessage(message, '*');
                    }
                    return;
                  }

                  const selectedBay = uData && uData.shelfId ? uData : null;
                  if (selectedBay && selectedBay.shelfId) {
                    Object.keys(bayMeshesMap).forEach(sId => {
                      const mesh = bayMeshesMap[sId];
                      if (mesh) {
                        mesh.material.opacity = (sId === selectedBay.shelfId) ? 0.35 : 0.0;
                      }
                    });

                    const message = JSON.stringify({
                      type: 'SHELF_SELECTED',
                      item: selectedBay
                    });

                    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
                      window.ReactNativeWebView.postMessage(message);
                    }
                    if (window.parent) {
                      window.parent.postMessage(message, '*');
                    }
                  }
                }
              }

              window.addEventListener('mousedown', (e) => {
                isDragging = true;
                hasMoved = false;
                prevTouchX = e.clientX;
                prevTouchY = e.clientY;
              });

              window.addEventListener('mousemove', (e) => {
                if (!isDragging) return;
                const dx = e.clientX - prevTouchX;
                const dy = e.clientY - prevTouchY;

                if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
                  hasMoved = true;
                }

                applyScreenDelta(dx, dy);

                prevTouchX = e.clientX;
                prevTouchY = e.clientY;
              });

              window.addEventListener('mouseup', (e) => {
                if (isDragging && !hasMoved) {
                  handleItemClick(e.clientX, e.clientY);
                }
                isDragging = false;
              });

              window.addEventListener('wheel', (e) => {
                e.preventDefault();
                const zoomFactor = e.deltaY > 0 ? 1.08 : 0.92;
                viewSize = Math.max(minZoom, Math.min(maxZoom, viewSize * zoomFactor));
                updateCamera();
              }, { passive: false });

              let touchStartX = 0;
              let touchStartY = 0;

              window.addEventListener('touchstart', (e) => {
                if (e.touches.length === 1) {
                  isDragging = true;
                  hasMoved = false;
                  prevTouchX = e.touches[0].clientX;
                  prevTouchY = e.touches[0].clientY;
                  touchStartX = prevTouchX;
                  touchStartY = prevTouchY;
                  initialPinch = null;
                } else if (e.touches.length === 2) {
                  isDragging = false;
                  hasMoved = true;
                  const dx = e.touches[0].clientX - e.touches[1].clientX;
                  const dy = e.touches[0].clientY - e.touches[1].clientY;
                  initialPinch = Math.hypot(dx, dy);
                  initialViewSize = viewSize;
                }
              }, { passive: false });

              window.addEventListener('touchmove', (e) => {
                if (e.touches.length === 1 && isDragging) {
                  const dx = e.touches[0].clientX - prevTouchX;
                  const dy = e.touches[0].clientY - prevTouchY;

                  const totalMove = Math.hypot(
                    e.touches[0].clientX - touchStartX,
                    e.touches[0].clientY - touchStartY
                  );
                  if (totalMove > 8) {
                    hasMoved = true;
                  }

                  applyScreenDelta(dx, dy);

                  prevTouchX = e.touches[0].clientX;
                  prevTouchY = e.touches[0].clientY;
                  e.preventDefault();
                } else if (e.touches.length === 2 && initialPinch) {
                  const dx = e.touches[0].clientX - e.touches[1].clientX;
                  const dy = e.touches[0].clientY - e.touches[1].clientY;
                  const curDist = Math.hypot(dx, dy);
                  const scale = initialPinch / curDist;

                  viewSize = Math.max(minZoom, Math.min(maxZoom, initialViewSize * scale));
                  updateCamera();
                  e.preventDefault();
                }
              }, { passive: false });

              window.addEventListener('touchend', (e) => {
                if (e.changedTouches.length === 1 && !hasMoved) {
                  handleItemClick(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
                }
                if (e.touches.length === 0) {
                  isDragging = false;
                  initialPinch = null;
                }
              });

              function animate() {
                requestAnimationFrame(animate);
                const t = Date.now() * 0.003;
                if (librarianArrowGroup) {
                  librarianArrowGroup.position.y = 3.2 + Math.sin(t * 2.8) * 0.18;
                  librarianArrowGroup.rotation.y += 0.018;
                }
                if (guideArrowGroup && guideArrowGroup.visible) {
                  guideArrowGroup.position.y = 5.6 + Math.sin(t * 3.4) * 0.35;
                  guideArrowGroup.rotation.y += 0.025;
                }
                renderer.render(scene, camera);
              }
              animate();

              window.addEventListener('message', (event) => {
                try {
                  const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
                  if (data && data.type === 'SELECT_SHELF') {
                    const targetId = data.shelfId || null;
                    Object.keys(bayMeshesMap).forEach(sId => {
                      const mesh = bayMeshesMap[sId];
                      if (mesh) {
                        mesh.material.opacity = (targetId && sId === targetId) ? 0.35 : 0.0;
                      }
                    });
                  } else if (data && data.type === 'POINT_SHELF_ARROW') {
                    pointArrowAtShelf(data.shelfId || null);
                  }
                } catch {}
              });

              window.addEventListener('resize', () => {
                updateCamera();
                renderer.setSize(window.innerWidth, window.innerHeight);
              });
            })();
`;
