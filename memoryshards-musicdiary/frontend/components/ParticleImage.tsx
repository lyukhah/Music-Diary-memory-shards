import React, { useRef, useEffect } from 'react';
import * as THREE from 'three';

interface Props {
  src: string;
  className?: string;
  interactable?: boolean;
}

export const ParticleImage: React.FC<Props> = ({ src, className = "", interactable = true }) => {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mountRef.current) return;

    const width = mountRef.current.clientWidth;
    const height = mountRef.current.clientHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 2000);
    camera.position.z = 400;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    mountRef.current.appendChild(renderer.domElement);

    const textureLoader = new THREE.TextureLoader();
    textureLoader.load(src, (texture) => {
      const img = texture.image;
      const res = 220; // Slightly higher density
      
      const canvas = document.createElement('canvas');
      canvas.width = res;
      canvas.height = res;
      const ctx = canvas.getContext('2d')!;

      // Create a random glass shard mask
      ctx.beginPath();
      const pointsCount = 5 + Math.floor(Math.random() * 5);
      const centerX = res / 2;
      const centerY = res / 2;
      const radius = res * 0.45;

      for (let i = 0; i < pointsCount; i++) {
        const angle = (i / pointsCount) * Math.PI * 2;
        const jitter = (Math.random() - 0.5) * (radius * 0.45);
        const px = centerX + Math.cos(angle) * (radius + jitter);
        const py = centerY + Math.sin(angle) * (radius + jitter);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(img, 0, 0, res, res);
      
      const imgData = ctx.getImageData(0, 0, res, res).data;

      const positions = new Float32Array(res * res * 3);
      const colors = new Float32Array(res * res * 3);
      const alpha = new Float32Array(res * res);

      let pIdx = 0;
      for (let y = 0; y < res; y++) {
        for (let x = 0; x < res; x++) {
          const idx = (y * res + x) * 4;
          const r = imgData[idx] / 255;
          const g = imgData[idx + 1] / 255;
          const b = imgData[idx + 2] / 255;
          const a = imgData[idx + 3] / 255;

          positions[pIdx * 3] = (x - res / 2) * 2;
          positions[pIdx * 3 + 1] = (res / 2 - y) * 2;
          positions[pIdx * 3 + 2] = 0;

          colors[pIdx * 3] = r;
          colors[pIdx * 3 + 1] = g;
          colors[pIdx * 3 + 2] = b;

          const distFromCenter = Math.sqrt(Math.pow(x - centerX, 2) + Math.pow(y - centerY, 2));
          alpha[pIdx] = a * (1.0 - Math.pow(distFromCenter / radius, 5));

          pIdx++;
        }
      }

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geometry.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));

      const material = new THREE.ShaderMaterial({
        transparent: true,
        vertexShader: `
          attribute float alpha;
          varying vec3 vColor;
          varying float vAlpha;
          varying float vDist;
          uniform float uTime;
          uniform vec2 uMouse;
          uniform float uHover;

          void main() {
            vColor = color;
            vAlpha = alpha;
            vec3 pos = position;

            // Slow elegant wave
            pos.z += sin(pos.x * 0.015 + uTime * 0.8) * 12.0;
            pos.z += cos(pos.y * 0.015 + uTime * 0.8) * 12.0;

            // Smooth Mouse Poke Interaction
            vec2 mouseWorld = uMouse * 220.0;
            float dist = distance(pos.xy, mouseWorld);
            vDist = dist;
            
            if (dist < 55.0) {
              float force = (55.0 - dist) / 55.0;
              float smoothForce = smoothstep(0.0, 1.0, force);
              pos.z -= smoothForce * 120.0 * uHover;
              pos.x += (pos.x - mouseWorld.x) * smoothForce * 2.5 * uHover;
              pos.y += (pos.y - mouseWorld.y) * smoothForce * 2.5 * uHover;
              
              // Add a bit of shimmer when interacted with
              vAlpha *= (1.0 + smoothForce * 0.5);
            }

            vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
            gl_PointSize = 2.2 * (450.0 / -mvPosition.z);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          varying float vAlpha;
          varying float vDist;
          void main() {
            if (vAlpha < 0.05) discard;
            
            vec3 finalColor = vColor;
            // Add a subtle ethereal glow color shift near the cursor
            if (vDist < 55.0) {
              float pulse = (55.0 - vDist) / 55.0;
              finalColor += vec3(0.1, 0.15, 0.25) * pulse;
            }

            gl_FragColor = vec4(finalColor, vAlpha);
          }
        `,
        uniforms: {
          uTime: { value: 0 },
          uMouse: { value: new THREE.Vector2(-10, -10) },
          uHover: { value: 0 }
        },
        vertexColors: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });

      const points = new THREE.Points(geometry, material);
      scene.add(points);

      let isDragging = false;
      let prevMouse = { x: 0, y: 0 };
      const mouse = new THREE.Vector2(-10, -10);

      const onMouseDown = (e: MouseEvent) => {
        isDragging = true;
        prevMouse = { x: e.clientX, y: e.clientY };
      };

      const onMouseMove = (e: MouseEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        mouse.x = ((e.clientX - rect.left) / width) * 2 - 1;
        mouse.y = -((e.clientY - rect.top) / height) * 2 + 1;
        material.uniforms.uMouse.value.set(mouse.x, mouse.y);
        material.uniforms.uHover.value = 1.0;

        if (isDragging) {
          const dx = e.clientX - prevMouse.x;
          const dy = e.clientY - prevMouse.y;
          points.rotation.y += dx * 0.003;
          points.rotation.x += dy * 0.003;
          prevMouse = { x: e.clientX, y: e.clientY };
        }
      };

      const onMouseUp = () => isDragging = false;

      renderer.domElement.addEventListener('mousedown', onMouseDown);
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);

      const animate = () => {
        requestAnimationFrame(animate);
        material.uniforms.uTime.value += 0.015;
        renderer.render(scene, camera);
      };
      animate();
    });

    return () => {
      renderer.dispose();
      mountRef.current?.removeChild(renderer.domElement);
    };
  }, [src]);

  return <div ref={mountRef} className={`w-full h-full ${className}`} />;
};