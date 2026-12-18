import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Sparkles } from 'lucide-react';

export default function JewelStage3D({ className = '' }) {
  const containerRef = useRef(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    let renderer;
    let frameId = 0;
    let observer;

    try {
      const width = container.clientWidth || 360;
      const height = container.clientHeight || 360;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
      camera.position.set(0, 1.15, 5.1);
      camera.lookAt(0, 0.05, 0);

      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      // Lighting from Stitch 3D scene: warm 24K champagne gold & alabaster highlights
      const ambientLight = new THREE.AmbientLight(0xfaf8f4, 0.72);
      scene.add(ambientLight);

      const keyLight = new THREE.PointLight(0xd4a23a, 3.0, 24);
      keyLight.position.set(3.5, 4.5, 4);
      scene.add(keyLight);

      const fillLight = new THREE.PointLight(0xfaf8f4, 1.9, 24);
      fillLight.position.set(-4, 2, 3);
      scene.add(fillLight);

      const rimLight = new THREE.PointLight(0xf3be54, 2.2, 24);
      rimLight.position.set(0, -2.5, -3);
      scene.add(rimLight);

      const jewelGroup = new THREE.Group();
      scene.add(jewelGroup);

      const goldMaterial = new THREE.MeshPhongMaterial({
        color: 0xd4a23a,
        emissive: 0x2a1d05,
        specular: 0xfaf8f4,
        shininess: 120,
      });

      const diamondMaterial = new THREE.MeshPhongMaterial({
        color: 0xfaf8f4,
        emissive: 0x26221c,
        specular: 0xffffff,
        shininess: 170,
        transparent: true,
        opacity: 0.93,
        flatShading: true,
      });

      // 24K Ring Band
      const bandMesh = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.16, 32, 100), goldMaterial);
      bandMesh.rotation.x = Math.PI * 0.08;
      jewelGroup.add(bandMesh);

      // Crown Setting Base
      const settingMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.18, 0.26, 24), goldMaterial);
      settingMesh.position.set(0, 1.15, 0);
      jewelGroup.add(settingMesh);

      // Halo Rim
      const haloMesh = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 16, 64), goldMaterial);
      haloMesh.rotation.x = Math.PI / 2;
      haloMesh.position.set(0, 1.32, 0);
      jewelGroup.add(haloMesh);

      // Faceted Solitaire Gem
      const gemMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 1), diamondMaterial);
      gemMesh.position.set(0, 1.48, 0);
      gemMesh.scale.set(1, 0.85, 1);
      jewelGroup.add(gemMesh);

      // 4 Gold Prongs
      for (let i = 0; i < 4; i += 1) {
        const angle = (i * Math.PI) / 2 + Math.PI / 4;
        const prong = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.42, 12), goldMaterial);
        prong.position.set(Math.cos(angle) * 0.28, 1.38, Math.sin(angle) * 0.28);
        prong.rotation.z = -Math.cos(angle) * 0.2;
        prong.rotation.x = Math.sin(angle) * 0.2;
        jewelGroup.add(prong);
      }

      // Obsidian & Gold Pedestal
      const pedestalMat = new THREE.MeshPhongMaterial({
        color: 0x1c1a17,
        specular: 0xd4a23a,
        shininess: 65,
      });
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.72, 0.12, 64), pedestalMat);
      pedestal.position.set(0, -1.45, 0);
      scene.add(pedestal);

      const pedestalRim = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.025, 16, 100), goldMaterial);
      pedestalRim.rotation.x = Math.PI / 2;
      pedestalRim.position.set(0, -1.39, 0);
      scene.add(pedestalRim);

      // Floating Gold Dust Particles
      const particleCount = 54;
      const particlesGeo = new THREE.BufferGeometry();
      const positions = new Float32Array(particleCount * 3);
      for (let i = 0; i < particleCount; i += 1) {
        positions[i * 3] = (Math.random() - 0.5) * 6.4;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 4.2;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 4.2;
      }
      particlesGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const particlesMat = new THREE.PointsMaterial({
        color: 0xf3be54,
        size: 0.048,
        transparent: true,
        opacity: 0.72,
      });
      const particles = new THREE.Points(particlesGeo, particlesMat);
      scene.add(particles);

      let targetOffsetX = 0;
      let targetOffsetY = 0;
      let dragOffsetX = 0;
      let dragOffsetY = 0;
      let isDragging = false;
      let prevX = 0;
      let prevY = 0;

      const onPointerDown = (e) => {
        isDragging = true;
        prevX = e.clientX;
        prevY = e.clientY;
      };
      const onPointerMove = (e) => {
        const rect = container.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          targetOffsetX = ((e.clientX - rect.left) / rect.width - 0.5) * 0.75;
          targetOffsetY = ((e.clientY - rect.top) / rect.height - 0.5) * 0.45;
        }
        if (isDragging) {
          dragOffsetX += (e.clientX - prevX) * 0.01;
          dragOffsetY = Math.max(-0.6, Math.min(0.6, dragOffsetY + (e.clientY - prevY) * 0.008));
          prevX = e.clientX;
          prevY = e.clientY;
        }
      };
      const onPointerUp = () => {
        isDragging = false;
      };

      container.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);

      const handleResize = () => {
        if (!container || !renderer) return;
        const w = container.clientWidth || 320;
        const h = container.clientHeight || 320;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };

      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(handleResize);
        observer.observe(container);
      } else {
        window.addEventListener('resize', handleResize);
      }

      const clock = new THREE.Clock();
      const animate = () => {
        frameId = requestAnimationFrame(animate);
        const t = clock.getElapsedTime();
        jewelGroup.rotation.y = t * 0.45 + targetOffsetX + dragOffsetX;
        jewelGroup.rotation.x = Math.sin(t * 0.6) * 0.08 + targetOffsetY * 0.5 + dragOffsetY;
        jewelGroup.position.y = Math.sin(t * 1.4) * 0.12;
        gemMesh.rotation.y = -t * 0.35;
        particles.rotation.y = t * 0.08;
        renderer.render(scene, camera);
      };
      animate();

      return () => {
        cancelAnimationFrame(frameId);
        container.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        if (observer) observer.disconnect();
        else window.removeEventListener('resize', handleResize);
        renderer.dispose();
      };
    } catch {
      setWebglFailed(true);
      return undefined;
    }
  }, []);

  if (webglFailed) {
    return (
      <div className={`stage-fallback ${className}`}>
        <div className="stage-orb-ring" />
        <Sparkles size={42} />
      </div>
    );
  }

  return <div ref={containerRef} className={`stage-canvas ${className}`} aria-label="Interactive 3D Jewel Stage" />;
}
