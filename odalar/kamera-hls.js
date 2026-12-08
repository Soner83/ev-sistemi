// /odalar/kamera içine gömülür (build-flow.mjs): yedek yayın (HLS) açılışı.
// go2rtc H.265'te ilk görüntü parçası hazır olana kadar ~7 sn geçiyor, ama oturumu 5 sn'de siliyor.
// Bu yüzden önce oturum canlı tutulup parça beklenir, hazır olunca oynatıcıya verilir.
var hazirlik = 0, hlsT = 0;
function hlsYeniden() {
  if (hazirlik) return; hazirlik = 1; hlsT = Date.now();
  var bas = Date.now(), canli = 0;
  var birak = function () { clearInterval(canli); hazirlik = 0; hlsT = Date.now(); };
  var olmadi = function () { birak(); setTimeout(hlsYeniden, 2000); };
  var ana = '/kapi/api/stream.m3u8?src=' + SRC + '&mp4&_=' + bas;
  fetch(ana).then(function (r) { return r.text(); }).then(function (t) {
    var alt = t.split('\n').filter(function (l) { return l && l.charAt(0) !== '#'; })[0];
    var liste = new URL(alt.trim(), new URL(ana, location.href)).href;
    var id = liste.match(/[?&]id=([^&]+)/)[1], kok = liste.slice(0, liste.lastIndexOf('/') + 1);
    // Parça isteği görüntüyü tüketir: yalnız oturum düşmek üzereyken (4. sn'den sonra) iste. Hızlı kameralar hiç görmez.
    canli = setInterval(function () { if (Date.now() - bas > 3500) fetch(kok + 'segment.m4s?id=' + id + '&n=0').catch(function () {}); }, 1000);
    (function dene() {
      fetch(kok + 'init.mp4?id=' + id).then(function (r) { return r.ok ? r.arrayBuffer() : null; }).then(function (b) {
        if (b && b.byteLength) { birak(); hlsAc(liste); }
        else if (Date.now() - bas < 20000) setTimeout(dene, 300);
        else olmadi();
      }).catch(olmadi);
    })();
  }).catch(olmadi);
}
