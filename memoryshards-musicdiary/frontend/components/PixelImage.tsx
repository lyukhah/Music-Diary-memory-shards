import React, { useRef, useEffect, useState } from 'react';

interface Props {
  src: string;
  pixelSize?: number;
  className?: string;
  interactable?: boolean;
}

export const PixelImage: React.FC<Props> = ({ src, pixelSize = 12, className = "", interactable = true }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [mouse, setMouse] = useState({ x: -1000, y: -1000 });
  const imageRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = new Image();
    img.src = src;
    img.onload = () => {
      imageRef.current = img;
      render();
    };
  }, [src]);

  const render = () => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    // Clear and draw small
    ctx.imageSmoothingEnabled = false;
    
    // Draw original image pixelated
    const sw = w / pixelSize;
    const sh = h / pixelSize;
    
    const offCanvas = document.createElement('canvas');
    offCanvas.width = sw;
    offCanvas.height = sh;
    const offCtx = offCanvas.getContext('2d')!;
    offCtx.drawImage(img, 0, 0, sw, sh);
    
    ctx.drawImage(offCanvas, 0, 0, sw, sh, 0, 0, w, h);

    // Mouse Interaction: Un-pixelate lens
    if (interactable && mouse.x > 0) {
      const radius = 100;
      ctx.save();
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, radius, 0, Math.PI * 2);
      ctx.clip();
      
      // Draw a higher-res version in the circle
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = 0.5;
      ctx.drawImage(img, 0, 0, w, h);
      ctx.restore();
    }
  };

  useEffect(() => {
    render();
  }, [mouse, pixelSize]);

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setMouse({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    });
  };

  return (
    <div 
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setMouse({ x: -1000, y: -1000 })}
      className={`relative overflow-hidden grayscale contrast-125 ${className}`}
    >
      <canvas 
        ref={canvasRef} 
        width={800} 
        height={800} 
        className="w-full h-full block"
      />
      <div className="absolute inset-0 pointer-events-none border border-white/10"></div>
      <div className="scanline"></div>
    </div>
  );
};