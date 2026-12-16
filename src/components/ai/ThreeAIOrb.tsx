// ========================================================
// THREE.JS AI GLOWING ORB & ORBITAL CORE
// Lightweight 3D interactive particle visualizer for Amplofy AI
// ========================================================

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface ThreeAIOrbProps {
  state?: 'idle' | 'thinking' | 'streaming';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export default function ThreeAIOrb({ state = 'idle', size = 'md', className = '' }: ThreeAIOrbProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webGLSupported, setWebGLSupported] = useState(true);

  // Pixel dimensions based on size prop
  const dim = size === 'sm' ? 48 : size === 'lg' ? 140 : 80;

  useEffect(() => {
    // Check reduced motion preference
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setWebGLSupported(false);
      return;
    }

    // Check WebGL availability
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) {
      setWebGLSupported(false);
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    // 1. Scene & Camera Setup
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
    camera.position.z = 4.2;

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
    });
    renderer.setSize(dim, dim);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // 2. Central Core: Glowing Teal Icosahedron
    const coreGeo = new THREE.IcosahedronGeometry(1.0, 1);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x0f766e, // Amplofy Teal
      wireframe: true,
      transparent: true,
      opacity: 0.85,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    scene.add(coreMesh);

    // 3. Inner Gold Crystal
    const innerGeo = new THREE.OctahedronGeometry(0.55);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b, // Amplofy Gold
      wireframe: false,
      transparent: true,
      opacity: 0.9,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    scene.add(innerMesh);

    // 4. Orbital Gold Rings
    const ringGeo = new THREE.TorusGeometry(1.5, 0.025, 8, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xd97706,
      transparent: true,
      opacity: 0.6,
    });

    const ring1 = new THREE.Mesh(ringGeo, ringMat);
    ring1.rotation.x = Math.PI / 3;
    ring1.rotation.y = Math.PI / 6;
    scene.add(ring1);

    const ring2 = new THREE.Mesh(ringGeo, ringMat);
    ring2.rotation.x = -Math.PI / 4;
    ring2.rotation.y = -Math.PI / 3;
    scene.add(ring2);

    // 5. Stardust Particles (36 subtle points)
    const particleCount = 36;
    const posArray = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount * 3; i += 3) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 2 - 1);
      const r = 1.7 + Math.random() * 0.6;
      posArray[i] = r * Math.sin(phi) * Math.cos(theta);
      posArray[i + 1] = r * Math.sin(phi) * Math.sin(theta);
      posArray[i + 2] = r * Math.cos(phi);
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
    const particleMat = new THREE.PointsMaterial({
      size: 0.07,
      color: 0x5eead4,
      transparent: true,
      opacity: 0.75,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // 6. Interactive Pointer Lerp
    let mouseX = 0;
    let mouseY = 0;
    let targetX = 0;
    let targetY = 0;

    const handleMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      targetX = x * 1.5;
      targetY = y * 1.5;
    };

    window.addEventListener('mousemove', handleMouseMove);

    // 7. Animation Loop
    let animId: number;
    let clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const delta = clock.getDelta();
      const time = clock.getElapsedTime();

      // Lerp mouse
      mouseX += (targetX - mouseX) * 0.05;
      mouseY += (targetY - mouseY) * 0.05;

      const speedMultiplier = state === 'streaming' ? 2.8 : state === 'thinking' ? 2.0 : 1.0;

      coreMesh.rotation.y += 0.4 * delta * speedMultiplier;
      coreMesh.rotation.x += 0.2 * delta * speedMultiplier;

      innerMesh.rotation.y -= 0.6 * delta * speedMultiplier;
      innerMesh.rotation.z += 0.3 * delta * speedMultiplier;

      ring1.rotation.z += 0.5 * delta * speedMultiplier;
      ring2.rotation.z -= 0.4 * delta * speedMultiplier;

      particles.rotation.y += 0.25 * delta * speedMultiplier;

      // Pulse scaling
      const pulse = 1 + Math.sin(time * (state === 'streaming' ? 4 : 2)) * 0.05;
      coreMesh.scale.set(pulse, pulse, pulse);

      scene.rotation.y = mouseX;
      scene.rotation.x = mouseY;

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('mousemove', handleMouseMove);
      renderer.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      innerGeo.dispose();
      innerMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      if (container) container.innerHTML = '';
    };
  }, [dim, state]);

  // CSS Fallback when WebGL is unavailable or reduced motion is active
  if (!webGLSupported) {
    return (
      <div
        className={`relative flex items-center justify-center rounded-full bg-gradient-to-tr from-teal-600 via-teal-500 to-amber-500 p-0.5 shadow-md shadow-teal-500/20 ${className}`}
        style={{ width: dim, height: dim }}
      >
        <div className="w-full h-full rounded-full bg-slate-900 flex items-center justify-center">
          <div className="w-2/3 h-2/3 rounded-full bg-teal-400/40 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`inline-block relative overflow-hidden select-none pointer-events-none ${className}`}
      style={{ width: dim, height: dim }}
    />
  );
}
