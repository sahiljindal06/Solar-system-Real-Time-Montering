// Remove or comment out these lines:

// Create a group for Mercury's orbit
const mercuryOrbit = new THREE.Group();
scene.add(mercuryOrbit);

// Create Mercury and add it to the group
const geometry2 = new THREE.SphereGeometry(0.5, 32, 16);
const material2 = new THREE.MeshBasicMaterial({ map: mercuryTexture });
const sphere2 = new THREE.Mesh(geometry2, material2);
sphere2.position.x = 3; // Orbit radius from the sun
mercuryOrbit.add(sphere2);

// Create a group for venus orbit
const venusOrbit = new THREE.Group();
scene.add(venusOrbit);

//create venus
const geometry3 = new THREE.SphereGeometry(0.5, 32, 16);
const material3 = new THREE.MeshBasicMaterial({ map: venusTexture });
const sphere3 = new THREE.Mesh(geometry3, material3);
sphere3.position.x = 5; // Orbit radius from the sun
venusOrbit.add(sphere3);