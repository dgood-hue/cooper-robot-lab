import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import './style.css'

// -------------------------------
// UI + state
// -------------------------------
const canvas = document.querySelector('#app-canvas')
const scoreValue = document.querySelector('#score-value')
const testRobotButton = document.querySelector('#test-robot-btn')
const resetButton = document.querySelector('#reset-btn')
const statusLine = document.querySelector('#status-line')
const partButtons = Array.from(document.querySelectorAll('[data-part]'))
const rotateControls = document.querySelector('#rotate-controls')
const rotateLeftButton = document.querySelector('#rotate-left-btn')
const rotateRightButton = document.querySelector('#rotate-right-btn')
const spinButton = document.querySelector('#spin-btn')
const doneButton = document.querySelector('#done-btn')

const PART_LABELS = {
  head: 'Head',
  body: 'Body',
  arms: 'Arms',
  legs: 'Legs',
  brain: 'Brain',
  heart: 'Heart Core'
}

const PART_POINTS = {
  head: 5,
  body: 5,
  arms: 5,
  legs: 5,
  brain: 10,
  heart: 10
}

const REQUIRED_PARTS = ['head', 'body', 'arms', 'legs', 'brain', 'heart']
const GHOST_BASE_OPACITY = 0.22
const ROTATE_STEP = THREE.MathUtils.degToRad(15)

let score = 0
let selectedPartId = null
let selectedOutlines = []
const installAnimations = []
const confettiBursts = []

const testAnimation = {
  active: false,
  startTime: 0,
  duration: 1100
}

const spinAnimation = {
  active: false,
  partId: null,
  startTime: 0,
  duration: 600,
  startRotationY: 0
}

function updateScore(nextScore) {
  score = nextScore
  scoreValue.textContent = String(score)
}

function setStatus(text, isGood = false) {
  statusLine.textContent = text
  statusLine.classList.toggle('is-good', isGood)
}

function easeOutBack(t) {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3)
}

function lerp(a, b, t) {
  return a + (b - a) * t
}

// -------------------------------
// Scene + renderer
// -------------------------------
const scene = new THREE.Scene()
scene.background = new THREE.Color(0xeaf4ff)

const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  100
)
camera.position.set(4, 3.5, 6)
camera.lookAt(0, 1, 0)

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
renderer.shadowMap.enabled = true
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.setSize(window.innerWidth, window.innerHeight)

const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
controls.target.set(0, 1, 0)
controls.minPolarAngle = 0.3
controls.maxPolarAngle = 1.2
controls.minDistance = 4
controls.maxDistance = 12
controls.update()

const raycaster = new THREE.Raycaster()
const pointerNdc = new THREE.Vector2()
let pointerDown = null

const ambientLight = new THREE.AmbientLight(0xffffff, 0.68)
scene.add(ambientLight)

const directionalLight = new THREE.DirectionalLight(0xffffff, 1.2)
directionalLight.position.set(6, 8, 4)
directionalLight.castShadow = true
directionalLight.shadow.mapSize.set(2048, 2048)
directionalLight.shadow.camera.near = 0.5
directionalLight.shadow.camera.far = 30
directionalLight.shadow.camera.left = -10
directionalLight.shadow.camera.right = 10
directionalLight.shadow.camera.top = 10
directionalLight.shadow.camera.bottom = -10
scene.add(directionalLight)

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(30, 30),
  new THREE.MeshStandardMaterial({ color: 0xe9f2ff, roughness: 0.95 })
)
floor.rotation.x = -Math.PI / 2
floor.receiveShadow = true
scene.add(floor)

const grid = new THREE.GridHelper(30, 30, 0xb7c7e8, 0xcad7f0)
grid.position.y = 0.01
scene.add(grid)

// -------------------------------
// Robot stand + rig root
// -------------------------------
const standMaterial = new THREE.MeshStandardMaterial({
  color: 0xdbe4f2,
  metalness: 0.25,
  roughness: 0.55
})

const standBase = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 0.28, 48), standMaterial)
standBase.position.y = 0.14
standBase.castShadow = true
standBase.receiveShadow = true
scene.add(standBase)

const standPost = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.4, 24), standMaterial)
standPost.position.set(0, 0.7, -0.95)
standPost.castShadow = true
standPost.receiveShadow = true
scene.add(standPost)

const robotRig = new THREE.Group()
scene.add(robotRig)

const ghostMaterial = new THREE.MeshStandardMaterial({
  color: 0x7f96c4,
  transparent: true,
  opacity: GHOST_BASE_OPACITY,
  roughness: 0.9,
  metalness: 0
})

const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x3b82f6, metalness: 0.2, roughness: 0.45 })
const headMaterial = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.3, roughness: 0.4 })
const armMaterial = new THREE.MeshStandardMaterial({ color: 0x60a5fa, metalness: 0.25, roughness: 0.45 })
const legMaterial = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.25, roughness: 0.42 })
const brainMaterial = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.1, roughness: 0.55 })
const eyeMaterial = new THREE.MeshStandardMaterial({
  color: 0x93c5fd,
  emissive: 0x1d4ed8,
  emissiveIntensity: 0.45
})
const heartMaterial = new THREE.MeshStandardMaterial({
  color: 0xef4444,
  emissive: 0xdc2626,
  emissiveIntensity: 0.35,
  metalness: 0.1,
  roughness: 0.3
})

const outlineMaterial = new THREE.MeshBasicMaterial({
  color: 0xffde59,
  side: THREE.BackSide,
  transparent: true,
  opacity: 0.95,
  depthWrite: false
})

function makeGhostBox(width, height, depth) {
  return new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), ghostMaterial.clone())
}

function makeGhostSphere(radius) {
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 20), ghostMaterial.clone())
}

function makeArmMesh() {
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.92, 0.3), armMaterial)
  arm.castShadow = true
  arm.receiveShadow = true
  return arm
}

function makeLegMesh() {
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.58, 0.42), legMaterial)
  leg.castShadow = true
  leg.receiveShadow = true
  return leg
}

const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.45, 0.9), bodyMaterial)
bodyMesh.castShadow = true
bodyMesh.receiveShadow = true

const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.42, 28, 28), headMaterial)
headMesh.castShadow = true
headMesh.receiveShadow = true

const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 16), eyeMaterial)
leftEye.position.set(-0.14, 0.03, 0.36)
leftEye.castShadow = true
const rightEye = leftEye.clone()
rightEye.position.x = 0.14
headMesh.add(leftEye, rightEye)

const armsGroup = new THREE.Group()
const leftArm = makeArmMesh()
leftArm.position.set(-0.85, 1.05, 0)
const rightArm = makeArmMesh()
rightArm.position.set(0.85, 1.05, 0)
armsGroup.add(leftArm, rightArm)

const legsGroup = new THREE.Group()
const leftLeg = makeLegMesh()
leftLeg.position.set(-0.35, 0.25, 0)
const rightLeg = makeLegMesh()
rightLeg.position.set(0.35, 0.25, 0)
legsGroup.add(leftLeg, rightLeg)

const brainMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.12), brainMaterial)
brainMesh.castShadow = true
brainMesh.receiveShadow = true

const heartMesh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 22, 22), heartMaterial)
heartMesh.castShadow = true
heartMesh.receiveShadow = true

const ghosts = {
  body: makeGhostBox(1.25, 1.45, 0.9),
  head: makeGhostSphere(0.42),
  arms: new THREE.Group(),
  legs: new THREE.Group(),
  brain: makeGhostBox(0.32, 0.14, 0.12),
  heart: makeGhostSphere(0.14)
}

ghosts.body.position.set(0, 0.9, 0)
ghosts.head.position.set(0, 1.75, 0)
ghosts.brain.position.set(0, 1.75, 0.25)
ghosts.heart.position.set(0, 1.05, 0.35)

const ghostLeftArm = makeGhostBox(0.34, 0.92, 0.3)
ghostLeftArm.position.set(-0.85, 1.05, 0)
const ghostRightArm = makeGhostBox(0.34, 0.92, 0.3)
ghostRightArm.position.set(0.85, 1.05, 0)
ghosts.arms.add(ghostLeftArm, ghostRightArm)

const ghostLeftLeg = makeGhostBox(0.4, 0.58, 0.42)
ghostLeftLeg.position.set(-0.35, 0.25, 0)
const ghostRightLeg = makeGhostBox(0.4, 0.58, 0.42)
ghostRightLeg.position.set(0.35, 0.25, 0)
ghosts.legs.add(ghostLeftLeg, ghostRightLeg)

Object.values(ghosts).forEach((ghostObject) => {
  robotRig.add(ghostObject)
})

const parts = {
  body: {
    id: 'body',
    label: PART_LABELS.body,
    points: PART_POINTS.body,
    installed: false,
    object: bodyMesh,
    ghost: ghosts.body,
    targetPosition: new THREE.Vector3(0, 0.9, 0),
    targetRotation: new THREE.Euler(0, 0, 0),
    ghostPulseUntil: 0
  },
  head: {
    id: 'head',
    label: PART_LABELS.head,
    points: PART_POINTS.head,
    installed: false,
    object: headMesh,
    ghost: ghosts.head,
    targetPosition: new THREE.Vector3(0, 1.75, 0),
    targetRotation: new THREE.Euler(0, 0, 0),
    ghostPulseUntil: 0
  },
  arms: {
    id: 'arms',
    label: PART_LABELS.arms,
    points: PART_POINTS.arms,
    installed: false,
    object: armsGroup,
    ghost: ghosts.arms,
    targetPosition: new THREE.Vector3(0, 0, 0),
    targetRotation: new THREE.Euler(0, 0, 0),
    ghostPulseUntil: 0
  },
  legs: {
    id: 'legs',
    label: PART_LABELS.legs,
    points: PART_POINTS.legs,
    installed: false,
    object: legsGroup,
    ghost: ghosts.legs,
    targetPosition: new THREE.Vector3(0, 0, 0),
    targetRotation: new THREE.Euler(0, 0, 0),
    ghostPulseUntil: 0
  },
  brain: {
    id: 'brain',
    label: PART_LABELS.brain,
    points: PART_POINTS.brain,
    installed: false,
    object: brainMesh,
    ghost: ghosts.brain,
    targetPosition: new THREE.Vector3(0, 1.75, 0.25),
    targetRotation: new THREE.Euler(0, 0, 0),
    ghostPulseUntil: 0
  },
  heart: {
    id: 'heart',
    label: PART_LABELS.heart,
    points: PART_POINTS.heart,
    installed: false,
    object: heartMesh,
    ghost: ghosts.heart,
    targetPosition: new THREE.Vector3(0, 1.05, 0.35),
    targetRotation: new THREE.Euler(0, 0, 0),
    ghostPulseUntil: 0
  }
}

const selectableMeshes = []

function tagPartObject(partId, object3d) {
  object3d.traverse((node) => {
    node.userData.partId = partId
    if (node.isMesh) {
      selectableMeshes.push(node)
    }
  })
}

Object.values(parts).forEach((part) => {
  part.object.visible = false
  part.object.position.copy(part.targetPosition)
  part.object.rotation.copy(part.targetRotation)
  part.object.scale.set(1, 1, 1)
  tagPartObject(part.id, part.object)
  robotRig.add(part.object)
})

function partButton(partId) {
  return partButtons.find((button) => button.dataset.part === partId)
}

function setPartButtonState(partId, installed) {
  const button = partButton(partId)
  if (!button) return
  button.disabled = installed
  button.classList.toggle('is-installed', installed)
}

function clearSelectionOutline() {
  selectedOutlines.forEach((outline) => {
    if (outline.parent) {
      outline.parent.remove(outline)
    }
  })
  selectedOutlines = []
}

function setSpinUi(isActive) {
  spinButton.classList.toggle('is-active', isActive)
  spinButton.textContent = isActive ? 'Stop Spin' : 'Spin'
}

function stopSpinAnimation() {
  spinAnimation.active = false
  spinAnimation.partId = null
  setSpinUi(false)
}

function updateRotateUi() {
  rotateControls.classList.toggle('hidden', !selectedPartId)
}

function addOutlineForMesh(mesh) {
  const outline = new THREE.Mesh(mesh.geometry, outlineMaterial)
  outline.scale.setScalar(1.06)
  outline.userData.isOutline = true
  outline.raycast = () => null
  mesh.add(outline)
  selectedOutlines.push(outline)
}

function setSelectedPart(partId) {
  const canSelect = partId && parts[partId] && parts[partId].installed
  const nextSelected = canSelect ? partId : null

  if (selectedPartId === nextSelected) return

  clearSelectionOutline()
  if (spinAnimation.active && spinAnimation.partId !== nextSelected) {
    stopSpinAnimation()
  }

  selectedPartId = nextSelected
  updateRotateUi()

  if (!selectedPartId) return

  parts[selectedPartId].object.traverse((node) => {
    if (node.isMesh && !node.userData.isOutline) {
      addOutlineForMesh(node)
    }
  })
}

function setGhostOpacity(ghostObject, opacity) {
  ghostObject.traverse((node) => {
    if (node.isMesh && node.material) {
      node.material.opacity = opacity
      node.material.transparent = true
    }
  })
}

function installPart(partId) {
  const part = parts[partId]
  if (!part || part.installed) return

  part.installed = true
  part.ghost.visible = false
  part.object.visible = true
  part.object.rotation.copy(part.targetRotation)
  part.ghostPulseUntil = 0

  const spawnY = part.targetPosition.y + 0.8
  const spawnXOffset = (Math.random() - 0.5) * 0.25
  part.object.position.set(part.targetPosition.x + spawnXOffset, spawnY, part.targetPosition.z)
  part.object.scale.set(0.2, 0.2, 0.2)

  installAnimations.push({
    partId,
    startTime: performance.now(),
    duration: 380,
    fromPosition: part.object.position.clone(),
    toPosition: part.targetPosition.clone(),
    fromScale: 0.2,
    toScale: 1
  })

  setPartButtonState(partId, true)
  updateScore(score + part.points)
  setStatus(`${part.label} installed!`, true)
}

function clearRobotAssembly() {
  installAnimations.length = 0

  Object.values(parts).forEach((part) => {
    part.installed = false
    part.object.visible = false
    part.object.position.copy(part.targetPosition)
    part.object.rotation.copy(part.targetRotation)
    part.object.scale.set(1, 1, 1)
    part.ghost.visible = true
    part.ghostPulseUntil = 0
    setGhostOpacity(part.ghost, GHOST_BASE_OPACITY)
    setPartButtonState(part.id, false)
  })

  robotRig.position.set(0, 0, 0)
  robotRig.rotation.set(0, 0, 0)
  leftArm.rotation.set(0, 0, 0)
  rightArm.rotation.set(0, 0, 0)
  eyeMaterial.emissiveIntensity = 0.45
  heartMaterial.emissiveIntensity = 0.35

  testAnimation.active = false
  stopSpinAnimation()
  setSelectedPart(null)
  updateScore(0)
  setStatus('Tap a part to start building.', false)
}

function missingPartIds() {
  return REQUIRED_PARTS.filter((id) => !parts[id].installed)
}

function spawnConfettiBurst() {
  const particleCount = 110
  const positions = new Float32Array(particleCount * 3)
  const colors = new Float32Array(particleCount * 3)
  const velocities = new Float32Array(particleCount * 3)

  const palette = [
    new THREE.Color(0xf97316),
    new THREE.Color(0x22c55e),
    new THREE.Color(0x3b82f6),
    new THREE.Color(0xeab308),
    new THREE.Color(0xec4899)
  ]

  for (let i = 0; i < particleCount; i += 1) {
    const i3 = i * 3
    positions[i3] = (Math.random() - 0.5) * 0.45
    positions[i3 + 1] = 2.2 + Math.random() * 0.35
    positions[i3 + 2] = (Math.random() - 0.5) * 0.45

    const theta = Math.random() * Math.PI * 2
    const up = 2.2 + Math.random() * 2.5
    const spread = 1.2 + Math.random() * 1.4
    velocities[i3] = Math.cos(theta) * spread
    velocities[i3 + 1] = up
    velocities[i3 + 2] = Math.sin(theta) * spread

    const color = palette[Math.floor(Math.random() * palette.length)]
    colors[i3] = color.r
    colors[i3 + 1] = color.g
    colors[i3 + 2] = color.b
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))

  const material = new THREE.PointsMaterial({
    size: 0.09,
    vertexColors: true,
    transparent: true,
    opacity: 1,
    depthWrite: false
  })

  const points = new THREE.Points(geometry, material)
  points.position.set(0, 0, 0)
  scene.add(points)

  confettiBursts.push({
    points,
    geometry,
    material,
    positions,
    velocities,
    age: 0,
    duration: 1.2
  })
}

function pulseMissingGhosts(missingIds) {
  const now = performance.now()
  missingIds.forEach((id) => {
    parts[id].ghostPulseUntil = Math.max(parts[id].ghostPulseUntil, now + 900)
  })
}

function runRobotTest() {
  const missingIds = missingPartIds()

  if (missingIds.length > 0) {
    const missingLabels = missingIds.map((id) => PART_LABELS[id])
    setStatus(`Missing: ${missingLabels.join(', ')}`, false)
    pulseMissingGhosts(missingIds)
    return
  }

  updateScore(score + 25)
  setStatus('Robot test passed! +25 bonus', true)
  testAnimation.active = true
  testAnimation.startTime = performance.now()
  spawnConfettiBurst()
}

function resolvePartIdFromHit(object3d) {
  let current = object3d
  while (current) {
    if (current.userData && current.userData.partId) {
      return current.userData.partId
    }
    current = current.parent
  }
  return null
}

function onCanvasPointerDown(event) {
  pointerDown = {
    pointerId: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    moved: false
  }
}

function onCanvasPointerMove(event) {
  if (!pointerDown || pointerDown.pointerId !== event.pointerId) return
  const dx = event.clientX - pointerDown.x
  const dy = event.clientY - pointerDown.y
  if (dx * dx + dy * dy > 64) {
    pointerDown.moved = true
  }
}

function onCanvasPointerUp(event) {
  if (!pointerDown || pointerDown.pointerId !== event.pointerId) return

  const wasDrag = pointerDown.moved
  pointerDown = null
  if (wasDrag) return

  const rect = canvas.getBoundingClientRect()
  pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
  pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

  raycaster.setFromCamera(pointerNdc, camera)

  const installedMeshes = selectableMeshes.filter((mesh) => {
    const partId = mesh.userData.partId
    return partId && parts[partId].installed && parts[partId].object.visible
  })

  const intersects = raycaster.intersectObjects(installedMeshes, false)
  if (intersects.length === 0) {
    setSelectedPart(null)
    return
  }

  const hitPartId = resolvePartIdFromHit(intersects[0].object)
  setSelectedPart(hitPartId)
}

function onCanvasPointerCancel() {
  pointerDown = null
}

canvas.addEventListener('pointerdown', onCanvasPointerDown)
canvas.addEventListener('pointermove', onCanvasPointerMove)
canvas.addEventListener('pointerup', onCanvasPointerUp)
canvas.addEventListener('pointercancel', onCanvasPointerCancel)

function rotateSelectedPart(deltaY) {
  if (!selectedPartId) return
  const part = parts[selectedPartId]
  if (!part || !part.installed) return
  part.object.rotation.y += deltaY
}

function toggleSelectedSpin() {
  if (!selectedPartId) return

  if (spinAnimation.active && spinAnimation.partId === selectedPartId) {
    stopSpinAnimation()
    return
  }

  const part = parts[selectedPartId]
  spinAnimation.active = true
  spinAnimation.partId = selectedPartId
  spinAnimation.startTime = performance.now()
  spinAnimation.startRotationY = part.object.rotation.y
  setSpinUi(true)
}

partButtons.forEach((button) => {
  button.addEventListener('click', () => {
    installPart(button.dataset.part)
  })
})

testRobotButton.addEventListener('click', runRobotTest)
resetButton.addEventListener('click', clearRobotAssembly)
rotateLeftButton.addEventListener('click', () => rotateSelectedPart(-ROTATE_STEP))
rotateRightButton.addEventListener('click', () => rotateSelectedPart(ROTATE_STEP))
spinButton.addEventListener('click', toggleSelectedSpin)
doneButton.addEventListener('click', () => setSelectedPart(null))

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
})

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        registration.update()
        console.log('Service worker registered:', registration.scope)
      })
      .catch((error) => {
        console.error('Service worker registration failed:', error)
      })
  })
}

// -------------------------------
// Animation loop
// -------------------------------
function updateInstallAnimations(now) {
  for (let i = installAnimations.length - 1; i >= 0; i -= 1) {
    const animation = installAnimations[i]
    const part = parts[animation.partId]
    const rawT = (now - animation.startTime) / animation.duration
    const t = Math.min(Math.max(rawT, 0), 1)
    const easedT = easeOutBack(t)

    part.object.position.set(
      lerp(animation.fromPosition.x, animation.toPosition.x, easedT),
      lerp(animation.fromPosition.y, animation.toPosition.y, easedT),
      lerp(animation.fromPosition.z, animation.toPosition.z, easedT)
    )

    const scale = lerp(animation.fromScale, animation.toScale, easedT)
    part.object.scale.set(scale, scale, scale)

    if (t >= 1) {
      part.object.position.copy(part.targetPosition)
      part.object.scale.set(1, 1, 1)
      installAnimations.splice(i, 1)
    }
  }
}

function updateGhostPulses(now) {
  Object.values(parts).forEach((part) => {
    if (part.installed || !part.ghost.visible) return

    if (part.ghostPulseUntil > now) {
      const t = (part.ghostPulseUntil - now) / 900
      const pulse = (Math.sin((1 - t) * Math.PI * 5) + 1) * 0.5
      const opacity = GHOST_BASE_OPACITY + pulse * 0.24
      setGhostOpacity(part.ghost, opacity)
    } else {
      setGhostOpacity(part.ghost, GHOST_BASE_OPACITY)
    }
  })
}

function updateSpinAnimation(now) {
  if (!spinAnimation.active) return

  const part = parts[spinAnimation.partId]
  if (!part || !part.installed) {
    stopSpinAnimation()
    return
  }

  const t = (now - spinAnimation.startTime) / spinAnimation.duration
  if (t >= 1) {
    part.object.rotation.y = spinAnimation.startRotationY
    stopSpinAnimation()
    return
  }

  const eased = easeOutCubic(t)
  part.object.rotation.y = spinAnimation.startRotationY + eased * Math.PI * 2
}

function updateTestAnimation(now) {
  if (!testAnimation.active) return

  const t = (now - testAnimation.startTime) / testAnimation.duration
  if (t >= 1) {
    testAnimation.active = false
    robotRig.position.y = 0
    leftArm.rotation.z = 0
    rightArm.rotation.z = 0
    eyeMaterial.emissiveIntensity = 0.45
    heartMaterial.emissiveIntensity = 0.35
    return
  }

  const bounce = Math.abs(Math.sin(t * Math.PI * 4)) * 0.16 * (1 - t * 0.5)
  robotRig.position.y = bounce

  if (parts.arms.installed) {
    const wave = Math.sin(t * Math.PI * 10) * 0.35
    leftArm.rotation.z = wave
    rightArm.rotation.z = -wave
  }

  const pulse = 0.8 + Math.abs(Math.sin(t * Math.PI * 8)) * 1.1
  if (parts.head.installed) {
    eyeMaterial.emissiveIntensity = pulse
  }
  if (parts.heart.installed) {
    heartMaterial.emissiveIntensity = pulse + 0.25
  }
}

function updateConfetti(deltaSeconds) {
  for (let i = confettiBursts.length - 1; i >= 0; i -= 1) {
    const burst = confettiBursts[i]
    burst.age += deltaSeconds

    const count = burst.positions.length / 3
    for (let p = 0; p < count; p += 1) {
      const p3 = p * 3
      burst.velocities[p3 + 1] -= 6.5 * deltaSeconds

      burst.positions[p3] += burst.velocities[p3] * deltaSeconds
      burst.positions[p3 + 1] += burst.velocities[p3 + 1] * deltaSeconds
      burst.positions[p3 + 2] += burst.velocities[p3 + 2] * deltaSeconds
    }

    burst.geometry.attributes.position.needsUpdate = true
    burst.material.opacity = Math.max(0, 1 - burst.age / burst.duration)

    if (burst.age >= burst.duration) {
      scene.remove(burst.points)
      burst.geometry.dispose()
      burst.material.dispose()
      confettiBursts.splice(i, 1)
    }
  }
}

let lastFrameTime = performance.now()

function animate(now) {
  const deltaSeconds = Math.min((now - lastFrameTime) / 1000, 0.05)
  lastFrameTime = now

  updateInstallAnimations(now)
  updateGhostPulses(now)
  updateSpinAnimation(now)
  updateTestAnimation(now)
  updateConfetti(deltaSeconds)

  controls.update()
  renderer.render(scene, camera)
  requestAnimationFrame(animate)
}

clearRobotAssembly()
requestAnimationFrame(animate)
