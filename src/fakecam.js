// A painted stand-in for the webcam (?fake): a cosy room with someone in it,
// so the snow and frost have something to show when there's no camera.
export function fakeCamera(schedule = requestAnimationFrame) {
  const c = document.createElement('canvas');
  c.width = 1280;
  c.height = 720;
  const x = c.getContext('2d');
  const draw = (t) => {
    const s = t / 1000;
    // wall
    const g = x.createLinearGradient(0, 0, 0, 720);
    g.addColorStop(0, '#e8d6bf');
    g.addColorStop(1, '#b89a7c');
    x.fillStyle = g;
    x.fillRect(0, 0, 1280, 720);
    // lamp glow
    const lg = x.createRadialGradient(1060, 250, 10, 1060, 250, 360);
    lg.addColorStop(0, 'rgba(255,214,150,0.9)');
    lg.addColorStop(1, 'rgba(255,214,150,0)');
    x.fillStyle = lg;
    x.fillRect(0, 0, 1280, 720);
    x.fillStyle = '#f6e7c8';
    x.beginPath();
    x.moveTo(1010, 180); x.lineTo(1110, 180); x.lineTo(1140, 260); x.lineTo(980, 260); x.fill();
    x.fillStyle = '#5b4636';
    x.fillRect(1056, 260, 8, 300);
    // shelf + books
    x.fillStyle = '#7a5a43';
    x.fillRect(80, 300, 330, 14);
    ['#c0392b', '#2e6f5e', '#e2b04a', '#34495e', '#8e5b3e', '#cf6a4c'].forEach((col, i) => {
      x.fillStyle = col;
      x.fillRect(96 + i * 44, 200 + (i % 3) * 12, 34, 100 - (i % 3) * 12);
    });
    // plant
    x.fillStyle = '#3f7a4f';
    for (let i = 0; i < 7; i++) {
      x.beginPath();
      x.ellipse(250 + Math.sin(i * 1.7) * 60, 470 - i * 18, 70, 22, i * 0.5 - 1.4, 0, Math.PI * 2);
      x.fill();
    }
    x.fillStyle = '#c96f4a';
    x.fillRect(205, 500, 90, 110);
    // person
    const px = 640 + Math.sin(s * 0.6) * 24, py = 300 + Math.sin(s * 0.9) * 6;
    x.fillStyle = '#b8323a';
    x.beginPath();
    x.ellipse(px, py + 360, 270, 220, 0, Math.PI, 0);
    x.fill();
    x.fillStyle = '#f5f0e6';
    for (let i = 0; i < 9; i++) x.fillRect(px - 240 + i * 60, py + 230, 30, 12);
    x.fillStyle = '#e9b99a';
    x.fillRect(px - 38, py + 70, 76, 80);
    x.beginPath();
    x.ellipse(px, py, 108, 132, 0, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#3a2620';
    x.beginPath();
    x.ellipse(px, py - 60, 122, 92, 0, Math.PI, 0);
    x.fill();
    x.fillRect(px - 122, py - 62, 34, 170);
    x.fillRect(px + 88, py - 62, 34, 170);
    x.fillStyle = '#2b1c18';
    x.beginPath(); x.arc(px - 38, py + 4, 9, 0, Math.PI * 2); x.arc(px + 38, py + 4, 9, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#a0524a';
    x.lineWidth = 6;
    x.lineCap = 'round';
    x.beginPath(); x.arc(px, py + 48, 28, 0.2, Math.PI - 0.2); x.stroke();
    x.fillStyle = 'rgba(40,30,25,0.55)';
    x.font = '22px sans-serif';
    x.fillText('test camera (?fake)', 24, 700);
    schedule(draw);
  };
  draw(0);
  return c.captureStream(30);
}
