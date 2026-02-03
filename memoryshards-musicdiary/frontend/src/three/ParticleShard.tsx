import { useEffect, useRef } from "react";
import * as THREE from "three";

interface ParticleShardProps {
  imageUrl: string;
  audioLevel?: number; // optional, for future audio-reactive visuals
}

export default function ParticleShard({
  imageUrl,
  audioLevel = 0,
}: ParticleShardProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
    camera.position.z = 3;

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
    });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(300, 300);
    containerRef.current.appendChild(renderer.domElement);

    const loader = new THREE.TextureLoader();
    loader.load(imageUrl, (texture) => {
      const geometry = new THREE.PlaneGeometry(2, 2, 120, 120);

      const material = new THREE.ShaderMaterial({
        transparent: true,
        uniforms: {
          uTexture: { value: texture },
          uTime: { value: 0 },
          uAudio: { value: 0 },
        },
        vertexShader: `
          uniform float uTime;
          uniform float uAudio;
          varying vec2 vUv;

          void main() {
            vUv = uv;
            vec3 pos = position;
            float wave = sin(uTime * 1.5 + pos.y * 6.0) * 0.05;
            pos.z += wave + uAudio * 0.15;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D uTexture;
          varying vec2 vUv;

          void main() {
            vec4 color = texture2D(uTexture, vUv);
            if (color.a < 0.1) discard;
            gl_FragColor = color;
          }
        `,
      });

      const mesh = new THREE.Mesh(geometry, material);
      scene.add(mesh);

      const clock = new THREE.Clock();

      const animate = () => {
        material.uniforms.uTime.value = clock.getElapsedTime();
        material.uniforms.uAudio.value = audioLevel;
        renderer.render(scene, camera);
        requestAnimationFrame(animate);
      };

      animate();
    });

    return () => {
      renderer.dispose();
      containerRef.current?.removeChild(renderer.domElement);
    };
  }, [imageUrl, audioLevel]);

  return <div ref={containerRef} />;
}
