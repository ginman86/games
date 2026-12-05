// A player's picture as a page element: their photo, or an emoji if they
// chose one, or the first letter of their name.
export function avatar(profile) {
  const el = document.createElement('span');
  el.className = 'avatar';
  const photo = profile?.photo;
  if (photo?.startsWith('data:image/')) {
    const img = document.createElement('img');
    img.src = photo;
    img.alt = '';
    img.draggable = false;
    el.append(img);
  } else {
    el.textContent = photo || (profile?.name ?? '?').slice(0, 1).toUpperCase();
  }
  return el;
}
