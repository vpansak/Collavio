function videoEmbed(platform, value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port) throw Error('Use a valid HTTPS video link.');
  const host = url.hostname.replace(/^www\./, '').toLowerCase();
  if (platform === 'Direct video' && /\.(mp4|webm)$/i.test(url.pathname)) return url.href;
  let id;
  if (platform === 'YouTube' && ['youtube.com','m.youtube.com','youtu.be'].includes(host)) {
    id = host === 'youtu.be' ? url.pathname.slice(1) : url.searchParams.get('v') || url.pathname.match(/^\/(?:shorts|embed)\/([^/]+)/)?.[1];
    if (/^[\w-]{11}$/.test(id || '')) return `https://www.youtube-nocookie.com/embed/${id}`;
  }
  if (platform === 'Instagram' && host === 'instagram.com') {
    const match = url.pathname.match(/^\/(reel|p|tv)\/([\w-]+)\/?$/);
    if (match) return `https://www.instagram.com/${match[1]}/${match[2]}/embed/`;
  }
  if (platform === 'Google Drive' && host === 'drive.google.com') {
    id = url.pathname.match(/^\/file\/d\/([\w-]+)/)?.[1] || url.searchParams.get('id');
    if (/^[\w-]{10,}$/.test(id || '')) return `https://drive.google.com/file/d/${id}/preview`;
  }
  if (platform === 'Facebook' && ['facebook.com','m.facebook.com','fb.watch'].includes(host)) {
    if ((host === 'fb.watch' && /^\/[\w-]+\/?$/.test(url.pathname)) || /^\/(?:reel\/\d+|watch\/?|[^/]+\/videos\/\d+)\/?$/.test(url.pathname)) return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url.href)}&show_text=false`;
  }
  throw Error(`Enter a supported ${platform} video link matching the selected platform.`);
}
module.exports = { videoEmbed };
