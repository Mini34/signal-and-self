export async function addWorkshopGallery({ THREE, model, renderer }) {
  const walnut = new THREE.MeshStandardMaterial({ color: '#503a2c', roughness: .59 });
  const brass = new THREE.MeshStandardMaterial({ color: '#b59a70', roughness: .48, metalness: .3 });
  const canvasSurface = (width, height, draw) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext('2d'), width, height);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    return new THREE.MeshBasicMaterial({ map, toneMapped: false });
  };

  function mountFrame({ name, at, angle = 0, width, height, surface, opensResume = false }) {
    const mount = new THREE.Group();
    mount.name = name;
    mount.position.set(...at);
    mount.rotation.y = angle;

    const back = new THREE.Mesh(new THREE.BoxGeometry(width + .048, height + .048, .037), walnut);
    const inset = new THREE.Mesh(new THREE.PlaneGeometry(width + .018, height + .018), brass);
    inset.position.z = .019;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), surface);
    face.position.z = .0205;
    if (opensResume) {
      for (const part of [back, inset, face]) part.userData.workshopAction = 'resume';
    }
    mount.add(back, inset, face);
    model.add(mount);
    return mount;
  }

  const university = canvasSurface(1536, 180, (ctx, width, height) => {
    ctx.fillStyle = '#152e45';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#bc9e6d';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, width - 28, height - 28);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fbf2df';
    ctx.font = '74px Georgia, serif';
    ctx.fillText('UNIVERSITY OF TORONTO', width / 2, height * .55, width - 120);
    ctx.fillStyle = '#e2c59b';
    ctx.font = '600 30px system-ui';
    ctx.fillText('ELECTRICAL ENGINEERING', width / 2, height * .82, width - 145);
  });
  mountFrame({ name: 'University of Toronto · Electrical Engineering', at: [-1.62, 3.60, -2.707],
    width: 2.83, height: .30, surface: university });

  const resume = canvasSurface(620, 805, (ctx, width, height) => {
    ctx.fillStyle = '#ede4d0';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#233e50';
    ctx.textAlign = 'center';
    ctx.font = '54px Georgia, serif';
    ctx.fillText('Résumé', width / 2, 77);
    ctx.strokeStyle = '#ad9975';
    ctx.beginPath();
    ctx.moveTo(62, 96);
    ctx.lineTo(width - 62, 96);
    ctx.stroke();
    ctx.fillStyle = '#fffcf4';
    ctx.fillRect(52, 119, width - 104, 653);
    ctx.fillStyle = '#233e50';
    ctx.font = '42px Georgia, serif';
    ctx.fillText('Mina Soliman', width / 2, 200);
    ctx.font = '500 21px system-ui';
    ctx.fillText('Electrical Engineering', width / 2, 241);
    ctx.fillText('University of Toronto', width / 2, 273);
    ctx.textAlign = 'left';
    for (const [index, section] of ['Education', 'Selected engineering projects', 'Technical skills'].entries()) {
      const top = 336 + index * 139;
      ctx.fillStyle = '#2e4b59';
      ctx.font = '600 21px system-ui';
      ctx.fillText(section, 87, top);
      ctx.fillStyle = '#dbcdb8';
      for (let row = 1; row <= 3; row++) ctx.fillRect(88, top + row * 17, 414 - row * 24, 2);
    }
  });
  return mountFrame({ name: 'Mina Soliman · framed résumé', at: [-4.304, 2.87, -.49], angle: Math.PI / 2,
    width: .62, height: .805, surface: resume, opensResume: true });
}
