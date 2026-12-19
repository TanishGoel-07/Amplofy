import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export default function ThreeHeroScene() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [hasWebGL, setHasWebGL] = useState(true);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Check WebGL availability
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      if (!gl) {
        setHasWebGL(false);
        return;
      }
    } catch {
      setHasWebGL(false);
      return;
    }

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // 1. Scene & Camera
    const scene = new THREE.Scene();
    const width = container.clientWidth || 400;
    const height = container.clientHeight || 400;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.z = 7;

    // 2. Renderer
    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.appendChild(renderer.domElement);

    // 3. Lighting
    const ambientLight = new THREE.AmbientLight(0xfff5d6, 0.9);
    scene.add(ambientLight);

    const dirLight1 = new THREE.DirectionalLight(0xffecc2, 2.5);
    dirLight1.position.set(5, 8, 5);
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0x0f766e, 2.0);
    dirLight2.position.set(-6, -4, -3);
    scene.add(dirLight2);

    const pointLight = new THREE.PointLight(0xd4af37, 2, 10);
    pointLight.position.set(0, 0, 3);
    scene.add(pointLight);

    // 4. Gold Geometric Emblem Group (Centerpiece)
    const emblemGroup = new THREE.Group();

    // Metallic Gold Material
    const goldMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xd4af37),
      metalness: 0.9,
      roughness: 0.22,
      clearcoat: 0.8,
      clearcoatRoughness: 0.15,
      reflectivity: 1.0,
    });

    // Inner Teal Accent Material
    const tealMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x0f766e),
      metalness: 0.5,
      roughness: 0.35,
      clearcoat: 0.5,
    });

    // Orbital Ring 1
    const ringGeo1 = new THREE.TorusGeometry(2.1, 0.045, 32, 100);
    const ringMesh1 = new THREE.Mesh(ringGeo1, goldMaterial);
    ringMesh1.rotation.x = Math.PI / 3;
    emblemGroup.add(ringMesh1);

    // Orbital Ring 2 (Tilted)
    const ringGeo2 = new THREE.TorusGeometry(1.7, 0.035, 32, 100);
    const ringMesh2 = new THREE.Mesh(ringGeo2, tealMaterial);
    ringMesh2.rotation.y = Math.PI / 4;
    ringMesh2.rotation.x = -Math.PI / 6;
    emblemGroup.add(ringMesh2);

    // Central Core: Dual Intersecting Faceted Icosahedron (Geometric "A" Core)
    const coreGeo = new THREE.IcosahedronGeometry(1.05, 0);
    const coreMesh = new THREE.Mesh(coreGeo, goldMaterial);
    emblemGroup.add(coreMesh);

    // Wireframe Cage for Tech Glow
    const wireGeo = new THREE.IcosahedronGeometry(1.22, 1);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    emblemGroup.add(wireMesh);

    // 4-Pointed Sparkle Star at Apex of Orbit
    const starGeo = new THREE.OctahedronGeometry(0.32, 0);
    const starMesh = new THREE.Mesh(starGeo, goldMaterial);
    starMesh.position.set(1.5, 1.4, 0.3);
    emblemGroup.add(starMesh);

    scene.add(emblemGroup);

    // 5. Ambient Gold & Teal Floating Particles
    const particleCount = 140;
    const posArray = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount * 3; i += 3) {
      posArray[i] = (Math.random() - 0.5) * 10;
      posArray[i + 1] = (Math.random() - 0.5) * 10;
      posArray[i + 2] = (Math.random() - 0.5) * 8;
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(posArray, 3));

    const particleMat = new THREE.PointsMaterial({
      size: 0.055,
      color: 0xd4af37,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
    });
    const particleSystem = new THREE.Points(particleGeo, particleMat);
    scene.add(particleSystem);

    // 6. Interactive Mouse Lerp
    let mouseX = 0;
    let mouseY = 0;
    let targetX = 0;
    let targetY = 0;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      targetX = x * 1.5;
      targetY = -y * 1.5;
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });

    // 7. Resize Observer
    const handleResize = () => {
      if (!container) return;
      const newWidth = container.clientWidth;
      const newHeight = container.clientHeight;
      camera.aspect = newWidth / newHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(newWidth, newHeight);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // 8. Animation Loop
    let animId: number;
    let clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      // Smooth mouse follow
      mouseX += (targetX - mouseX) * 0.05;
      mouseY += (targetY - mouseY) * 0.05;

      if (!prefersReducedMotion) {
        emblemGroup.rotation.y = elapsed * 0.25 + mouseX * 0.8;
        emblemGroup.rotation.x = Math.sin(elapsed * 0.3) * 0.15 + mouseY * 0.8;
        ringMesh1.rotation.z = elapsed * 0.15;
        ringMesh2.rotation.z = -elapsed * 0.2;
        starMesh.rotation.y = elapsed * 1.2;
        coreMesh.rotation.x = elapsed * 0.2;
        particleSystem.rotation.y = elapsed * 0.04;
      } else {
        emblemGroup.rotation.y = mouseX * 0.4;
        emblemGroup.rotation.x = mouseY * 0.4;
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('mousemove', handleMouseMove);
      resizeObserver.disconnect();
      if (container && renderer.domElement) {
        container.removeChild(renderer.domElement);
      }
      // Dispose resources
      renderer.dispose();
      goldMaterial.dispose();
      tealMaterial.dispose();
      wireMat.dispose();
      particleMat.dispose();
      ringGeo1.dispose();
      ringGeo2.dispose();
      coreGeo.dispose();
      wireGeo.dispose();
      starGeo.dispose();
      particleGeo.dispose();
    };
  }, []);

  if (!hasWebGL) {
    return (
      <div className="w-full h-full min-h-[340px] flex items-center justify-center relative">
        <div className="w-64 h-64 rounded-full bg-gradient-to-tr from-teal-500/20 via-amber-400/20 to-teal-300/10 blur-2xl animate-pulse" />
        <img
          src="/brand/amplofy-brand-logo.jpg"
          alt="Amplofy 3D Visual"
          className="w-48 h-48 object-cover rounded-3xl shadow-2xl relative z-10 border border-teal-500/30"
        />
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="w-full h-full min-h-[340px] max-h-[500px] flex items-center justify-center relative select-none"
      aria-label="Interactive 3D Amplofy Gold Emblem"
    />
  );
}
