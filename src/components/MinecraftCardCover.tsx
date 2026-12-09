import React, { useEffect, useRef } from 'react';

/**
 * Custom High-Resolution Procedural Canvas Cover Artwork (<MinecraftCardCover />)
 * Zero external image URLs. Renders:
 * - Bright blue sky gradient with blocky white clouds
 * - Layered 3D isometric Minecraft terrain (grass #5D9B3A with pixel dithering,
 *   dirt #79553A, stone with diamond ore speckles #4DD0E1)
 * - Pixel-art oak tree & diamond pickaxe on the side
 * - Bold 3D cracked-stone block lettering reading "MINECRAFT" with Creeper face inside 'A'
 * - Clean Arabic badge "عالم مفتوح 3D"
 */
export const MinecraftCardCover: React.FC<{ className?: string }> = ({ className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 640;
    const H = 360;
    canvas.width = W;
    canvas.height = H;
    ctx.imageSmoothingEnabled = false;

    // 1. Bright sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
    skyGrad.addColorStop(0, '#38BDF8');
    skyGrad.addColorStop(0.58, '#7DD3FC');
    skyGrad.addColorStop(1, '#BAE6FD');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle sun glow in top-left
    ctx.fillStyle = 'rgba(254, 240, 138, 0.35)';
    ctx.fillRect(36, 22, 64, 64);
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(46, 32, 44, 44);

    // 2. Blocky white pixel clouds
    const drawCloud = (cx: number, cy: number, scale: number) => {
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillRect(cx, cy + 8 * scale, 56 * scale, 14 * scale);
      ctx.fillRect(cx + 10 * scale, cy, 34 * scale, 12 * scale);
      ctx.fillStyle = 'rgba(224,242,254,0.95)';
      ctx.fillRect(cx, cy + 18 * scale, 56 * scale, 4 * scale);
    };
    drawCloud(125, 28, 1.35);
    drawCloud(455, 22, 1.5);
    drawCloud(310, 62, 1.0);

    // Deterministic pseudo-random helper for pixel dithering
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // 3. Isometric 3D Voxel Block Renderer
    const tileW = 46;
    const tileH = 23;
    const blockH = 26;

    const drawIsoBlock = (
      gx: number,
      gy: number,
      gz: number,
      type: 'grass' | 'dirt' | 'stone' | 'diamond' | 'wood' | 'leaves'
    ) => {
      const originX = W * 0.5;
      const originY = 230;
      const sx = originX + (gx - gz) * (tileW * 0.5);
      const sy = originY + (gx + gz) * (tileH * 0.5) - gy * blockH;

      // Top diamond face
      ctx.beginPath();
      ctx.moveTo(sx, sy - tileH * 0.5);
      ctx.lineTo(sx + tileW * 0.5, sy);
      ctx.lineTo(sx, sy + tileH * 0.5);
      ctx.lineTo(sx - tileW * 0.5, sy);
      ctx.closePath();

      if (type === 'grass') ctx.fillStyle = '#5D9B3A';
      else if (type === 'dirt') ctx.fillStyle = '#79553A';
      else if (type === 'stone' || type === 'diamond') ctx.fillStyle = '#8A8A8A';
      else if (type === 'wood') ctx.fillStyle = '#A67C4E';
      else ctx.fillStyle = '#3F7D23';
      ctx.fill();

      // Pixel dithering on top face
      for (let i = 0; i < 9; i++) {
        const rx = (rand() - 0.5) * 20;
        const ry = (rand() - 0.5) * 9;
        if (type === 'grass') ctx.fillStyle = rand() > 0.5 ? '#6BB243' : '#4E862E';
        else if (type === 'leaves') ctx.fillStyle = rand() > 0.5 ? '#4E942D' : '#2E5E18';
        else ctx.fillStyle = 'rgba(0,0,0,0.14)';
        ctx.fillRect(Math.round(sx + rx), Math.round(sy + ry), 3, 3);
      }

      // Left face
      ctx.beginPath();
      ctx.moveTo(sx - tileW * 0.5, sy);
      ctx.lineTo(sx, sy + tileH * 0.5);
      ctx.lineTo(sx, sy + tileH * 0.5 + blockH);
      ctx.lineTo(sx - tileW * 0.5, sy + blockH);
      ctx.closePath();

      if (type === 'grass' || type === 'dirt') ctx.fillStyle = '#79553A';
      else if (type === 'stone' || type === 'diamond') ctx.fillStyle = '#6E6E6E';
      else if (type === 'wood') ctx.fillStyle = '#594124';
      else ctx.fillStyle = '#2F6119';
      ctx.fill();

      // Right face
      ctx.beginPath();
      ctx.moveTo(sx, sy + tileH * 0.5);
      ctx.lineTo(sx + tileW * 0.5, sy);
      ctx.lineTo(sx + tileW * 0.5, sy + blockH);
      ctx.lineTo(sx, sy + tileH * 0.5 + blockH);
      ctx.closePath();

      if (type === 'grass' || type === 'dirt') ctx.fillStyle = '#63442D';
      else if (type === 'stone' || type === 'diamond') ctx.fillStyle = '#585858';
      else if (type === 'wood') ctx.fillStyle = '#47331B';
      else ctx.fillStyle = '#254E13';
      ctx.fill();

      // Grass overhang lip on left & right faces
      if (type === 'grass') {
        ctx.fillStyle = '#528C32';
        ctx.beginPath();
        ctx.moveTo(sx - tileW * 0.5, sy);
        ctx.lineTo(sx, sy + tileH * 0.5);
        ctx.lineTo(sx, sy + tileH * 0.5 + 6);
        ctx.lineTo(sx - tileW * 0.5, sy + 6);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#447827';
        ctx.beginPath();
        ctx.moveTo(sx, sy + tileH * 0.5);
        ctx.lineTo(sx + tileW * 0.5, sy);
        ctx.lineTo(sx + tileW * 0.5, sy + 6);
        ctx.lineTo(sx, sy + tileH * 0.5 + 6);
        ctx.closePath();
        ctx.fill();
      }

      // Diamond ore speckles (#4DD0E1)
      if (type === 'diamond') {
        ctx.fillStyle = '#4DD0E1';
        ctx.fillRect(Math.round(sx - 15), Math.round(sy + 8), 5, 4);
        ctx.fillRect(Math.round(sx - 9), Math.round(sy + 16), 4, 5);
        ctx.fillStyle = '#A5F3FC';
        ctx.fillRect(Math.round(sx - 14), Math.round(sy + 9), 2, 2);

        ctx.fillStyle = '#4DD0E1';
        ctx.fillRect(Math.round(sx + 7), Math.round(sy + 11), 5, 4);
        ctx.fillRect(Math.round(sx + 13), Math.round(sy + 17), 4, 4);
      }

      // Crisp dark voxel edge lines
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    };

    // Draw 5x5 multi-layered isometric diorama (back-to-front painter's order)
    for (let gx = -2; gx <= 2; gx++) {
      for (let gz = -2; gz <= 2; gz++) {
        // Bottom stone & diamond ore layer
        const isDiamond = (gx === 2 && gz === 0) || (gx === 0 && gz === 2) || (gx === 1 && gz === 2);
        drawIsoBlock(gx, -2, gz, isDiamond ? 'diamond' : 'stone');
        // Middle dirt layer
        drawIsoBlock(gx, -1, gz, 'dirt');
        // Top grass layer (elevated hill on back-left)
        const hill = gx <= -1 && gz <= -1 ? 1 : 0;
        if (hill === 1) {
          drawIsoBlock(gx, 0, gz, 'dirt');
          drawIsoBlock(gx, 1, gz, 'grass');
        } else {
          drawIsoBlock(gx, 0, gz, 'grass');
        }
      }
    }

    // 4. Pixel-Art Oak Tree on the left hill (-2, 2, -2)
    drawIsoBlock(-2, 2, -2, 'wood');
    drawIsoBlock(-2, 3, -2, 'wood');
    for (let lx = -3; lx <= -1; lx++) {
      for (let lz = -3; lz <= -1; lz++) {
        drawIsoBlock(lx, 4, lz, 'leaves');
      }
    }
    drawIsoBlock(-2, 5, -2, 'leaves');

    // 5. Pixel-Art Diamond Pickaxe on the right side
    const drawPixelPickaxe = (ox: number, oy: number, px: number) => {
      const grid = [
        '000111100',
        '001222210',
        '012332221',
        '001214121',
        '000145410',
        '001454100',
        '014541000',
        '145410000',
        '111000000',
      ];
      const palette: Record<string, string> = {
        '1': '#1E293B',
        '2': '#22D3EE',
        '3': '#A5F3FC',
        '4': '#855832',
        '5': '#A67246',
      };
      for (let r = 0; r < grid.length; r++) {
        for (let c = 0; c < grid[r].length; c++) {
          const ch = grid[r][c];
          if (ch !== '0') {
            ctx.fillStyle = palette[ch];
            ctx.fillRect(ox + c * px, oy + r * px, px, px);
          }
        }
      }
    };
    drawPixelPickaxe(525, 165, 7);

    // 6. Bold 3D Cracked-Stone Block Lettering "MINECRAFT" with Creeper face inside 'A'
    const title = 'MINECRAFT';
    const titleY = 92;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 44px "Press Start 2P", monospace';

    // 3D Extruded dark stone shadow
    for (let depth = 8; depth >= 1; depth--) {
      ctx.fillStyle = depth > 4 ? '#1E293B' : '#475569';
      ctx.fillText(title, W * 0.5, titleY + depth);
    }

    // Main stone face gradient
    const textGrad = ctx.createLinearGradient(0, titleY - 24, 0, titleY + 24);
    textGrad.addColorStop(0, '#F8FAFC');
    textGrad.addColorStop(0.5, '#CBD5E1');
    textGrad.addColorStop(1, '#94A3B8');
    ctx.fillStyle = textGrad;
    ctx.fillText(title, W * 0.5, titleY);

    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1E293B';
    ctx.strokeText(title, W * 0.5, titleY);

    // Cracked stone detail lines across title
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(148, titleY - 12);
    ctx.lineTo(156, titleY - 2);
    ctx.lineTo(150, titleY + 8);
    ctx.moveTo(418, titleY - 14);
    ctx.lineTo(412, titleY - 3);
    ctx.lineTo(420, titleY + 9);
    ctx.stroke();

    // Iconic Creeper face inside the letter 'A' (6th letter of MINECRAFT)
    const creeperX = W * 0.5 + 88;
    const creeperY = titleY - 6;
    ctx.fillStyle = '#4ADE80';
    ctx.fillRect(creeperX - 9, creeperY - 8, 18, 18);
    ctx.fillStyle = '#1E293B';
    // Eyes
    ctx.fillRect(creeperX - 6, creeperY - 5, 4, 4);
    ctx.fillRect(creeperX + 2, creeperY - 5, 4, 4);
    // Mouth
    ctx.fillRect(creeperX - 2, creeperY, 4, 5);
    ctx.fillRect(creeperX - 5, creeperY + 2, 3, 6);
    ctx.fillRect(creeperX + 2, creeperY + 2, 3, 6);

    // 7. Clean Arabic Badge "عالم مفتوح 3D" in bottom-right corner
    const badgeW = 152;
    const badgeH = 34;
    const bx = W - badgeW - 14;
    const by = H - badgeH - 14;

    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.roundRect(bx + 2, by + 3, badgeW, badgeH, 10);
    ctx.fill();

    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.roundRect(bx, by, badgeW, badgeH, 10);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#1E293B';
    ctx.stroke();

    ctx.fillStyle = '#1E293B';
    ctx.font = '800 15px "Cairo", sans-serif';
    ctx.fillText('عالم مفتوح 3D', bx + badgeW * 0.5, by + badgeH * 0.52);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={`w-full h-full object-cover block pixelated ${className}`}
      aria-label="ماين كرافت 3D — عالم مفتوح"
    />
  );
};
