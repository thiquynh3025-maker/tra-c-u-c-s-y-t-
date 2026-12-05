const TIERS={
  tw:{n:'Trung ương / đầu ngành',c:'#ff4d4f'},
  tinh:{n:'Bệnh viện tỉnh / thành phố',c:'#ff7a3d'},
  huyen:{n:'Bệnh viện / TTYT huyện',c:'#b583ff'},
  tram:{n:'Trạm y tế xã / phường',c:'#35d07f'},
  pk:{n:'Phòng khám / tư nhân',c:'#3cc9e8'},
  kp:{n:'Chưa phân loại',c:'#cbd3e6'}};
const MODES={car:{n:'Ô tô',i:'🚗',p:'car',v:40,g:'driving'},moto:{n:'Xe máy',i:'🛵',p:'car',v:35,g:'driving'},bike:{n:'Xe đạp',i:'🚲',p:'bike',v:14,g:'bicycling'},foot:{n:'Đi bộ',i:'🚶',p:'foot',v:5,g:'walking'},ship:{n:'Tàu biển',i:'🚢',p:'sea',v:25,g:null}};
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let S={loc:null,land:'main',lastLand:'moto',all:[],mode:'moto',off:new Set(),sel:null,routes:null};

/* ---- Bản đồ ---- */
const map=L.map('map',{minZoom:5,maxBounds:[[2,95],[28,123]],maxBoundsViscosity:.9,zoomSnap:1,zoomDelta:1});
/* Khung nhìn ban đầu: vừa khít cả nước + Hoàng Sa, Trường Sa (zoom lẻ để lấp đầy chiều cao màn hình) */
function homeView(){const z=map.options.zoomSnap;map.options.zoomSnap=0;map.fitBounds([[6.2,102.6],[23.7,117.9]],{padding:[6,6],animate:false});map.options.zoomSnap=z}
homeView();
/* Thứ tự lớp: ảnh nền < viền ngoài < màu tỉnh < đường ranh giới < (các điểm, tuyến đường) < tên tỉnh */
[['pNb',370],['pUnder',380],['pFill',390],['pLine',395],['pLabel',450]].forEach(([n,z])=>{const p=map.createPane(n);p.style.zIndex=z;p.style.pointerEvents='none'});
/* Nền Esri World Street Map (không cần API key): màu sắc, nhãn gọn gàng gần giống Google Maps.
   Nếu muốn quay lại nền OpenStreetMap: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png' */
const tiles=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,maxNativeZoom:18,attribution:'Nền: Esri, HERE, Garmin, OpenStreetMap contributors | Ranh giới tỉnh: Free-GIS-Data | Nước láng giềng: Natural Earth'});
const gMark=L.layerGroup().addTo(map),gRoute=L.layerGroup().addTo(map),gMe=L.layerGroup().addTo(map);

/* ---- 34 tỉnh/thành sau sáp nhập: [tên hiển thị, 1 = không sáp nhập] ---- */
const COL={no:'#ffb02e',yes:'#8fbcf5',edge:'#16276e'};
const PROV={
 'ha noi':['TP Hà Nội',1],'hai phong':['TP Hải Phòng',0],'hue':['TP Huế',1],'da nang':['TP Đà Nẵng',0],'ho chi minh':['TP HCM',0],'can tho':['TP Cần Thơ',0],
 'lai chau':['Lai Châu',1],'dien bien':['Điện Biên',1],'son la':['Sơn La',1],'lang son':['Lạng Sơn',1],'cao bang':['Cao Bằng',1],'quang ninh':['Quảng Ninh',1],
 'thanh hoa':['Thanh Hoá',1],'nghe an':['Nghệ An',1],'ha tinh':['Hà Tĩnh',1],
 'tuyen quang':['Tuyên Quang',0],'lao cai':['Lào Cai',0],'thai nguyen':['Thái Nguyên',0],'phu tho':['Phú Thọ',0],'bac ninh':['Bắc Ninh',0],'hung yen':['Hưng Yên',0],'ninh binh':['Ninh Bình',0],
 'quang tri':['Quảng Trị',0],'quang ngai':['Quảng Ngãi',0],'gia lai':['Gia Lai',0],'dak lak':['Đắk Lắk',0],'khanh hoa':['Khánh Hoà',0],'lam dong':['Lâm Đồng',0],
 'dong nai':['Đồng Nai',0],'tay ninh':['Tây Ninh',0],'vinh long':['Vĩnh Long',0],'dong thap':['Đồng Tháp',0],'ca mau':['Cà Mau',0],'an giang':['An Giang',0]};
const ALIAS={'thua thien hue':'hue','hcm':'ho chi minh','tphcm':'ho chi minh','sai gon':'ho chi minh'};
const nz=s=>String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim()
  .replace(/^(tinh|thanh pho|tp|city of|province of)\s+/,'').replace(/\s+(province|city)$/,'');
/* Tìm tên tỉnh trong bất kỳ thuộc tính nào của đối tượng GeoJSON */
function pkey(pr){for(const v of Object.values(pr||{})){if(typeof v!=='string')continue;let k=nz(v);k=ALIAS[k]||k;if(PROV[k])return k}return null}

/* rút gọn đường viền (độ): dùng cho kiểm tra điểm trong lãnh thổ (rất nhanh) và cho vẽ */
function ringArea(r){let s=0;for(let i=0,j=r.length-1;i<r.length;j=i++)s+=r[j][1]*r[i][0]-r[i][1]*r[j][0];return Math.abs(s/2)}
function simp(r,tol){const pts=r.map(c=>L.point(c[1],c[0]));return L.LineUtil.simplify(pts,tol).map(p=>[p.y,p.x])}
const G={ok:false,land:[],rings:[],fill:[],under:[],line:[],nb:[],labels:[]};
function bbox(r){let a=90,b=180,c=-90,d=-180;r.forEach(p=>{if(p[0]<a)a=p[0];if(p[0]>c)c=p[0];if(p[1]<b)b=p[1];if(p[1]>d)d=p[1]});return[a,b,c,d]}
function inRing(la,ln,r){let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const[a,b]=r[i],[p,q]=r[j];if((b>ln)!==(q>ln)&&la<(p-a)*(ln-b)/(q-b)+a)c=!c}return c}
/* Điểm có nằm trong lãnh thổ Việt Nam không (dùng chính ranh giới đã vẽ; cho phép sai lệch ~2 km ở ven biển/biên giới) */
function inVN(la,ln){
  if(onArch(la,ln))return true;
  if(!G.ok)return la>=5&&la<=24&&ln>=101&&ln<=118;
  const t=(a,b)=>G.rings.some(n=>a>=n.b[0]&&a<=n.b[2]&&b>=n.b[1]&&b<=n.b[3]&&inRing(a,b,n.r));
  return t(la,ln)||[[.02,0],[-.02,0],[0,.02],[0,-.02]].some(d=>t(la+d[0],ln+d[1]));
}
/* Làm rõ dần khi zoom: zoom xa = màu phẳng như bản đồ hành chính; zoom gần = lộ dần đường phố OSM bên dưới */
function look(){
  const z=map.getZoom(),on=G.ok,el=$('map');
  el.classList.toggle('far',z<=8);el.classList.toggle('deep',z>=12);
  el.style.setProperty('--pf',Math.min(17,2+z*1.5)+'px');
  if(!on||z>8){if(!map.hasLayer(tiles))tiles.addTo(map);tiles.setOpacity(on?Math.min(1,(z-8)*.4):1)}
  else if(map.hasLayer(tiles))map.removeLayer(tiles);
  /* Ranh giới tải về chỉ chính xác ở mức tổng quan: zoom gần thì mờ dần rồi gỡ hẳn, nhường cho nền đường phố (nét bờ biển, biên giới chuẩn) */
  const fo=z<=8?1:Math.max(0,1-(z-8)*.4),uo=z<=8?1:Math.max(0,1-(z-8)*.35),lo=z<=8?1:Math.max(0,1-(z-8)*.45),bw=z<=8?1.2:1.6;
  const near=z>=11;
  const sw=(arr,show)=>arr.forEach(l=>{const h=map.hasLayer(l);if(show&&!h)l.addTo(map);else if(!show&&h)map.removeLayer(l)});
  sw(G.fill,on&&!near);sw(G.under,on&&!near);sw(G.line,on&&!near);sw(G.nb,!near);
  G.fill.forEach(l=>l.setStyle({fillOpacity:fo}));
  G.under.forEach(l=>l.setStyle({opacity:uo}));
  G.line.forEach(l=>l.setStyle({weight:bw,opacity:lo}));
  const no=z<=8?1:Math.max(0,1-(z-8)*.5);
  G.nb.forEach(l=>l.setStyle({fillOpacity:no,opacity:no}));
  layoutLabels();
}
/* Tên tỉnh: tỉnh lớn được ưu tiên, nhãn nào đè lên nhãn khác thì ẩn (zoom gần hơn sẽ hiện dần) */
function layoutLabels(){
  const pf=Math.min(17,2+map.getZoom()*1.5),placed=[];
  G.labels.forEach(l=>{
    const el=l.m.getElement&&l.m.getElement();if(!el)return;
    const p=map.latLngToContainerPoint(l.c),w=l.n.length*pf*.62+8,h=pf*1.3,b=[p.x-w/2,p.y-h/2,p.x+w/2,p.y+h/2];
    const hit=placed.some(q=>b[0]<q[2]&&b[2]>q[0]&&b[1]<q[3]&&b[3]>q[1]);
    el.style.visibility=hit?'hidden':'visible';if(!hit)placed.push(b);
  });
}
/* Ranh giới các nước láng giềng (Natural Earth): nền xám nhạt + đường biên giới nét đứt như Google Maps */
function drawNeighbors(){
  const R=L.canvas({pane:'pNb'});
  Object.values(NEIGHBORS).forEach(o=>{
    const ps=o.t==='Polygon'?[o.g]:o.g,ll=ps.map(p=>p.map(r=>r.map(c=>[c[1],c[0]])));
    G.nb.push(L.polygon(ll,{pane:'pNb',renderer:R,interactive:false,smoothFactor:1,color:'#8f9ab0',weight:1.5,dashArray:'6 4',fillColor:'#f3f0e8',fillOpacity:1}).addTo(map));
  });
}
drawNeighbors();
map.on('zoomend',look);
const polys=g=>!g?[]:g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];
function ringC(r){let a=0,x=0,y=0;for(let i=0,j=r.length-1;i<r.length;j=i++){const f=r[j][1]*r[i][0]-r[i][1]*r[j][0];a+=f;x+=(r[j][1]+r[i][1])*f;y+=(r[j][0]+r[i][0])*f}a/=2;return a?{a:Math.abs(a),c:[x/(6*a),y/(6*a)]}:null}

const GEO_PATH='Vietnam Administrative Divisions (Post-2025) - Đơn vị hành chính Việt Nam (Từ 2025)/Provinces.geojson';
const GEO_URLS=['https://cdn.jsdelivr.net/gh/nguyenduy1133/Free-GIS-Data@main/','https://raw.githubusercontent.com/nguyenduy1133/Free-GIS-Data/main/'].map(b=>b+encodeURI(GEO_PATH));
async function fetchGeo(){
  let cache=null;try{cache=await caches.open('vn-geo-v1')}catch(e){}
  for(const u of GEO_URLS){
    try{
      let r=cache&&await cache.match(u);
      if(!r){r=await fetch(u,{signal:AbortSignal.timeout(60000)});if(!r.ok)throw new Error('HTTP '+r.status);if(cache)try{await cache.put(u,r.clone())}catch(e){}}
      return await r.json();
    }catch(e){console.warn('Không tải được ranh giới từ',u,e)}
  }
  return null;
}
async function loadProvinces(){
  const j=await fetchGeo();
  if(!j||!j.features){status('Không tải được ranh giới tỉnh (cần có mạng). Đang dùng bản đồ nền OpenStreetMap.',1);look();return}
  const R={under:L.canvas({pane:'pUnder'}),fill:L.canvas({pane:'pFill'}),line:L.canvas({pane:'pLine'})};
  const grp={};
  j.features.forEach((f,i)=>{const ps=polys(f.geometry);if(!ps.length)return;const k=pkey(f.properties)||'?'+i;(grp[k]=grp[k]||[]).push(...ps)});
  Object.entries(grp).forEach(([k,ps])=>{
    const info=PROV[k],full=ps.map(p=>p.map(r=>r.map(c=>[c[1],c[0]]))),base={interactive:false,smoothFactor:1.5};
    full.forEach(p=>{const ar=ringArea(p[0]);G.land.push({b:bbox(p[0]),r:p[0],a:ar,id:G.land.length,big:ar>=.15})});
    full.forEach(p=>{const s=simp(p[0],.004);G.rings.push({b:bbox(s),r:s,id:G.rings.length,big:ringArea(s)>=.15})});
    const ll=full.map(p=>p.map(r=>r.length>40?simp(r,.0006):r));
    /* 1) viền dày phía dưới: sau khi tô màu chỉ còn nửa ngoài lộ ra => đường biên giới quốc gia/bờ biển liền nét */
    G.under.push(L.polygon(ll,{...base,pane:'pUnder',renderer:R.under,fill:false,color:COL.edge,weight:5,lineJoin:'round'}).addTo(map));
    /* 2) màu tỉnh */
    G.fill.push(L.polygon(ll,{...base,pane:'pFill',renderer:R.fill,stroke:false,fillColor:info&&info[1]?COL.no:COL.yes,fillOpacity:1}).addTo(map));
    /* 3) đường ranh giới giữa các tỉnh */
    G.line.push(L.polygon(ll,{...base,pane:'pLine',renderer:R.line,fill:false,color:COL.edge,weight:1.2,lineJoin:'round'}).addTo(map));
    if(info){
      let best=null;ps.forEach(p=>{const c=ringC(p[0]);if(c&&(!best||c.a>best.a))best=c});
      if(best){const mk=L.marker(best.c,{pane:'pLabel',interactive:false,keyboard:false,icon:L.divIcon({className:'prov',html:'<span>'+info[0]+'</span>',iconSize:[0,0]})}).addTo(map);G.labels.push({n:info[0],c:best.c,a:best.a,m:mk})}
    }
  });
  G.labels.sort((x,y)=>y.a-x.a);
  G.ok=true;look();
  if(Object.keys(grp).filter(k=>PROV[k]).length<30)console.warn('Chỉ nhận diện được',Object.keys(grp).filter(k=>PROV[k]).length,'/34 tỉnh; kiểm tra tên thuộc tính trong file GeoJSON.');
}
loadProvinces();look();

/* Hoàng Sa, Trường Sa của Việt Nam: khung vùng, đảo chính và đơn vị hành chính (sau 2025) */
const ARCH=[
 {n:'Quần đảo Hoàng Sa',key:'hoang sa',adm:'Đặc khu Hoàng Sa, TP Đà Nẵng, Việt Nam',box:[[15.6,110.8],[17.2,113.0]],
  pts:[[16.53,111.60,'Đảo Hoàng Sa'],[16.83,112.34,'Đảo Phú Lâm'],[16.67,112.73,'Đảo Linh Côn'],[15.78,111.20,'Đảo Tri Tôn']]},
 {n:'Quần đảo Trường Sa',key:'truong sa',adm:'Đặc khu Trường Sa, tỉnh Khánh Hòa, Việt Nam',box:[[6.4,111.4],[12.1,117.6]],
  pts:[[8.64,111.92,'Đảo Trường Sa Lớn'],[8.86,112.22,'Đá Tây A'],[11.43,114.33,'Đảo Song Tử Tây'],[10.38,114.48,'Đảo Sơn Ca'],[9.88,114.33,'Đảo Sinh Tồn'],[10.18,114.37,'Đảo Nam Yết'],[7.88,112.92,'Đảo An Bang']]}
];
const onArch=(la,ln)=>ARCH.find(o=>la>=o.box[0][0]&&la<=o.box[1][0]&&ln>=o.box[0][1]&&ln<=o.box[1][1]);
/* Tra cứu theo tên: "Hoàng Sa", "Trường Sa", "Đảo Song Tử Tây"... đi thẳng tới đúng vị trí (không qua dịch vụ tìm địa chỉ, vì dễ ra nhầm đường Hoàng Sa ở đất liền) */
const ISL={};
ARCH.forEach(o=>{
  const lab=(name)=>name+', '+o.adm;
  ISL[o.key]={lat:o.pts[0][0],lng:o.pts[0][1],label:lab(o.n)};
  o.pts.forEach(p=>{ISL[nz(p[2]).replace(/^dao /,'')]={lat:p[0],lng:p[1],label:lab(p[2])}});
});
function findIsland(q){
  const k=nz(q).replace(/\s+viet nam$/,'').replace(/^(quan dao|huyen dao|huyen|dac khu|dao)\s+/,'').replace(/\s+(quan dao|dac khu)$/,'');
  return ISL[k]||null;
}
/* OSM có lẫn cơ sở do nước khác đặt tên (chữ Hán, tiếng Anh...) trên các đảo này: chỉ giữ tên tiếng Việt */
const VIET=/[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
ARCH.forEach(o=>{
  o.pts.forEach(p=>L.circleMarker([p[0],p[1]],{radius:6,fillColor:'#ffb02e',fillOpacity:1,color:'#fff',weight:2}).addTo(map).bindTooltip(p[2]+' · '+o.adm)
    .on('click',e=>{L.DomEvent.stopPropagation(e);if(setLoc(p[0],p[1],p[2]+', '+o.adm))$('q').value=p[2]}));
  L.marker([o.box[1][0]+.2,(o.box[0][1]+o.box[1][1])/2],{icon:L.divIcon({className:'isl',html:o.n+'<small>Việt Nam</small>',iconSize:[170,34],iconAnchor:[85,34]}),interactive:false}).addTo(map);
});
[['Lào',19.2,102.4],['Campuchia',12.9,104.6],['Trung Quốc',24.8,104.2],['Thái Lan',15.6,101.2],['Myanmar',21.4,96.8],['Malaysia',4.4,102.4],['Philippines',15.2,121.6],['Biển Đông',14.3,113.8,'sea']].forEach(([n,a,b,k])=>
  L.marker([a,b],{icon:L.divIcon({className:'lbl '+(k||''),html:n,iconSize:[110,20],iconAnchor:[55,10]}),interactive:false}).addTo(map));

function km(a,b,c,d){const r=Math.PI/180,x=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 12742*Math.asin(Math.sqrt(x))}
function fmtT(s){const m=Math.max(1,Math.round(s/60));if(m<60)return m+' phút';const h=Math.floor(m/60),r=m%60;return h+' giờ'+(r?' '+r+' phút':'')}
function fmtD(m){return m<1000?Math.round(m)+' m':(m/1000).toFixed(1)+' km'}
function estS(d,mode){return d*(mode==='ship'?1.15:1.35)/MODES[mode].v*3600}
function status(t,e){$('st').textContent=t;$('st').className='status'+(e?' err':'')}

function classify(t){
  const n=(t.name||t['name:vi']||'').toLowerCase();
  if(/trạm y tế|trạm xá|y tế xã|y tế phường|y tế thị trấn/.test(n))return'tram';
  if(/phòng khám|phòng mạch|nha khoa|clinic|thẩm mỹ|chẩn đoán/.test(n))return'pk';
  if(t['operator:type']==='private'||/quốc tế|international|tư nhân|vinmec|hồng ngọc|medlatec|hoàn mỹ|vigor|thu cúc/.test(n))return'pk';
  if(/trung ương|quốc gia|chợ rẫy|bạch mai|việt đức|hữu nghị|đại học y/.test(n))return'tw';
  if(/tỉnh|thành phố|chuyên khoa|đa khoa trung tâm|sở y tế/.test(n))return'tinh';
  if(/huyện|quận|thị xã|khu vực|trung tâm y tế/.test(n))return'huyen';
  return'kp';
}
function addr(t){return t['addr:full']||[[t['addr:housenumber'],t['addr:street']].filter(Boolean).join(' '),t['addr:suburb']||t['addr:subdistrict']||t['addr:quarter'],t['addr:district'],t['addr:city']||t['addr:province']].filter(Boolean).join(', ')}

/* ---- Chọn vị trí ---- */
function setLoc(la,ln,label){
  if(!inVN(la,ln)){status('Vị trí nằm ngoài lãnh thổ Việt Nam. Hãy chọn một điểm trong lãnh thổ Việt Nam.',1);return false}
  S.loc={lat:la,lng:ln};S.land=landOf(la,ln);S.sel=null;gRoute.clearLayers();$('detail').hidden=true;
  gMe.clearLayers();
  L.marker([la,ln],{icon:L.divIcon({className:'',html:'<div class="me"></div>',iconSize:[18,18]}),zIndexOffset:1000}).addTo(gMe).bindTooltip(label||'Vị trí của bạn');
  load();return true;
}
/* Điểm này thuộc 'khối đất' nào: đất liền (kể cả đảo lớn nối cầu), đảo riêng, hay đảo/đá của Hoàng Sa-Trường Sa. Khác khối đất => phải đi đường biển */
function landOf(la,ln){
  const A=onArch(la,ln);
  if(A){let best=null,bd=1e9;A.pts.forEach(p=>{const d=km(la,ln,p[0],p[1]);if(d<bd){bd=d;best=p}});return bd<=25?'a:'+best[2]:'a:'+A.key}
  if(!G.ok)return'main';
  /* dùng đường viền gốc (không rút gọn) để không bỏ sót đảo nhỏ như Lý Sơn */
  const inB=(n,e)=>la>=n.b[0]-e&&la<=n.b[2]+e&&ln>=n.b[1]-e&&ln<=n.b[3]+e;
  const ins=G.land.filter(n=>inB(n,0)&&inRing(la,ln,n.r));
  if(ins.length){if(ins.some(n=>n.big))return'main';ins.sort((x,y)=>x.a-y.a);return'i:'+ins[0].id}
  /* điểm nằm sát bờ nhưng lọt ra ngoài viền: lấy khối đất gần nhất trong 3 km */
  let best=null,bd=3;const cl=Math.cos(la*Math.PI/180);
  G.land.forEach(n=>{if(!inB(n,.05))return;let m=1e9;for(const c of n.r){const d=(c[0]-la)**2+((c[1]-ln)*cl)**2;if(d<m)m=d}const d=Math.sqrt(m)*111;if(d<bd){bd=d;best=n}});
  return best&&!best.big?'i:'+best.id:'main';
}
const needSea=f=>{if(f.land===undefined)f.land=landOf(f.lat,f.lng);return f.sea!==undefined?f.sea:f.land!==S.land};
const effMode=f=>needSea(f)?'ship':(S.mode==='ship'?S.lastLand:S.mode);
/* Làm mờ phương tiện không dùng được: cần đi biển thì chỉ còn tàu; không cần thì tàu mờ đi */
function syncModes(){
  const f=S.sel,sea=f?needSea(f):false,anySea=!f&&S.land!=='main';
  const cur=f?effMode(f):(S.mode==='ship'?S.lastLand:S.mode);
  document.querySelectorAll('#modes button').forEach(b=>{
    const k=b.dataset.m,dim=k==='ship'?!(sea||anySea):sea;
    b.classList.toggle('dim',dim);b.classList.toggle('on',k===cur);
  });
}
const MYLOC='Vị trí của tôi';
async function geocode(q){
  try{
    const r=await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=vn&accept-language=vi&q='+encodeURIComponent(q),{signal:AbortSignal.timeout(15000)});
    if(r.ok){const j=await r.json();if(j.length)return{lat:+j[0].lat,lng:+j[0].lon,label:j[0].display_name}}
  }catch(e){console.warn('Nominatim lỗi',e)}
  try{
    const r=await fetch('https://photon.komoot.io/api/?limit=5&bbox=102,8,110,23.5&q='+encodeURIComponent(q),{signal:AbortSignal.timeout(15000)});
    if(r.ok){const j=await r.json();const f=j.features.find(x=>x.properties.countrycode==='VN')||j.features[0];
      if(f){const p=f.properties;return{lat:f.geometry.coordinates[1],lng:f.geometry.coordinates[0],label:[p.name,p.street,p.district,p.city,p.state].filter(Boolean).join(', ')}}}
  }catch(e){console.warn('Photon lỗi',e)}
  return null;
}
$('go').onclick=async()=>{
  const q=$('q').value.trim();
  if(q===MYLOC){$('gps').click();return}
  if(!q){status('Hãy nhập địa chỉ hoặc tên đường/phường.',1);return}
  const isl=findIsland(q);
  if(isl){setLoc(isl.lat,isl.lng,isl.label);return}
  status('Đang tìm địa chỉ…');
  const r=await geocode(q);
  if(!r){status('Không tìm thấy địa chỉ (hoặc dịch vụ tìm địa chỉ không phản hồi). Hãy thử ghi đầy đủ hơn, ví dụ "Phường 1, TP Vĩnh Long", hoặc bấm thẳng lên bản đồ.',1);return}
  setLoc(r.lat,r.lng,r.label);
};
$('q').onkeydown=e=>{if(e.key==='Enter')$('go').click()};
$('gps').onclick=()=>{
  if(!navigator.geolocation){status('Trình duyệt không hỗ trợ định vị.',1);return}
  status('Đang lấy vị trí…');
  navigator.geolocation.getCurrentPosition(p=>{if(setLoc(p.coords.latitude,p.coords.longitude,'Vị trí của bạn'))$('q').value=MYLOC},()=>status('Không lấy được vị trí. Hãy cho phép truy cập vị trí hoặc bấm lên bản đồ.',1),{enableHighAccuracy:true,timeout:12000});
};
map.on('click',e=>{if(setLoc(e.latlng.lat,e.latlng.lng,'Vị trí đã chọn trên bản đồ')&&$('q').value===MYLOC)$('q').value=''});
$('rad').onchange=()=>S.loc&&load();

/* ---- Tải cơ sở y tế (OpenStreetMap / Overpass) ---- */
let circle;
const OVP=['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter','https://overpass.kumi.systems/api/interpreter','https://overpass.openstreetmap.fr/api/interpreter'];
let loadId=0;
async function overpass(q){
  const ac=new AbortController(),t=setTimeout(()=>ac.abort(),30000);
  try{
    return await Promise.any(OVP.map(async u=>{
      const r=await fetch(u,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(q),signal:ac.signal});
      if(!r.ok)throw new Error('HTTP '+r.status);
      const j=await r.json();
      if(!j.elements)throw new Error('Dữ liệu trả về không hợp lệ');
      return j;
    }));
  }finally{clearTimeout(t);ac.abort()} /* có máy chủ trả lời trước thì huỷ các yêu cầu còn lại */
}
/* Nhớ kết quả đã tải: tìm lại cùng vị trí/bán kính hoặc đổi phương tiện sẽ hiện ngay */
const OVC=new Map();
const hashQ=s=>{let h=0;for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return 'ovc:'+h};
const lsGet=k=>{try{const v=JSON.parse(localStorage.getItem(k));return v&&Date.now()-v.t<864e5?v.j:null}catch(e){return null}};
const lsSet=(k,j)=>{try{localStorage.setItem(k,JSON.stringify({t:Date.now(),j}))}catch(e){try{Object.keys(localStorage).filter(x=>x.startsWith('ovc:')).forEach(x=>localStorage.removeItem(x))}catch(_){}}};
function ovp(q){
  if(OVC.has(q))return OVC.get(q);
  const k=hashQ(q),hit=lsGet(k);
  if(hit){const p=Promise.resolve(hit);OVC.set(q,p);return p}
  const p=overpass(q).then(j=>{lsSet(k,j);return j}).catch(e=>{OVC.delete(q);throw e});
  OVC.set(q,p);return p;
}
/* Hoàng Sa/Trường Sa gần như không có dữ liệu trong OpenStreetMap, nên bổ sung thủ công theo báo chí (vị trí lấy theo tọa độ đảo, cần xác nhận khi dùng) */
const CUR_SRC='Dữ liệu bổ sung từ báo Nhân Dân (special.nhandan.vn/Y-te-Truong-Sa); vị trí lấy theo tọa độ đảo, hãy xác nhận trước khi đi.';
const CURATED=[
 {id:'cur-tsl',lat:8.64,lng:111.92,name:'Trung tâm Y tế Trường Sa (Bệnh xá đảo Trường Sa Lớn)',tier:'huyen',note:'Quân y; Bệnh viện Quân y 175 hỗ trợ chuyên môn. '+CUR_SRC},
 {id:'cur-dta',lat:8.86,lng:112.22,name:'Bệnh xá Đá Tây A (Trung tâm Y tế Đá Tây A)',tier:'tram',note:'Quân y. '+CUR_SRC},
 {id:'cur-nye',lat:10.18,lng:114.37,name:'Trạm xá đảo Nam Yết',tier:'tram',note:'Quân y; Bệnh viện TW Quân đội 108 hỗ trợ chuyên môn. '+CUR_SRC},
 {id:'cur-stt',lat:11.43,lng:114.33,name:'Bệnh xá đảo Song Tử Tây',tier:'tram',note:'Quân y; Bệnh viện Quân y 103 hỗ trợ chuyên môn. '+CUR_SRC}
];
function curNear(lat,lng,R){return CURATED.map(c=>({id:c.id,lat:c.lat,lng:c.lng,t:{name:c.name,note:c.note},name:c.name,tier:c.tier,d:km(lat,lng,c.lat,c.lng)})).filter(c=>c.d<=R/1000)}
function parse(j,seen){
  const {lat,lng}=S.loc,out=[];
  j.elements.forEach(e=>{
    const la=e.lat??e.center?.lat,ln=e.lon??e.center?.lon,t=e.tags||{};
    if(la==null||(!t.name&&!t['name:vi'])||!inVN(la,ln))return;
    if(onArch(la,ln)&&!VIET.test(t['name:vi']||t.name))return;
    if(seen.has(e.type+e.id))return;seen.add(e.type+e.id);
    out.push({id:e.type+e.id,lat:la,lng:ln,t,name:t['name:vi']||t.name,tier:classify(t),d:km(lat,lng,la,ln)});
  });
  return out;
}
async function load(){
  const arch=onArch(S.loc.lat,S.loc.lng);
  if(arch&&+$('rad').value<100)$('rad').value='100'; /* các đảo cách xa nhau nên tự mở rộng bán kính */
  const id=++loadId,R=+$('rad').value*1000,{lat:la0,lng:ln0}=S.loc;
  /* làm tròn ~100 m để tìm lại gần cùng chỗ vẫn dùng được bộ nhớ đệm */
  const lat=+la0.toFixed(3),lng=+ln0.toFixed(3);
  if(circle)circle.remove();
  circle=L.circle([la0,ln0],{radius:R,color:'#ffb02e',weight:2.5,dashArray:'8 6',fillColor:'#ffb02e',fillOpacity:.07,interactive:false}).addTo(map);
  map.fitBounds(circle.getBounds(),{animate:false});
  S.all=curNear(la0,ln0,R).sort((x,y)=>x.d-y.d);render();
  if(arch){
    status(S.all.length?`Tìm thấy ${S.all.length} cơ sở y tế trên quần đảo (bán kính ${$('rad').value} km). Dữ liệu tổng hợp từ báo chí, hãy xác nhận trước khi đi; khẩn cấp gọi 115.`:'Chưa có dữ liệu cơ sở y tế trên quần đảo Hoàng Sa. Hãy chọn một vị trí trên đất liền hoặc gọi 115 khi khẩn cấp.');
    return;
  }
  status('Đang tải cơ sở y tế quanh bạn…');
  const a=`(around:${R},${lat},${lng})`,seen=new Set(),withClinic=R<=30000;
  const hp=ovp(`[out:json][timeout:25];(nwr["amenity"="hospital"]${a};nwr["healthcare"="hospital"]${a};);out center tags qt 500;`);
  const cp=withClinic?ovp(`[out:json][timeout:25];(nwr["amenity"~"^(clinic|doctors)$"]${a};nwr["healthcare"~"^(clinic|centre|doctor)$"]${a};);out center tags qt 700;`):null;
  let nh=0,nc=0,hDone=false,cDone=!withClinic;
  const add=j=>{const n=parse(j,seen);S.all=S.all.concat(n).sort((x,y)=>x.d-y.d);render();return n.length};
  const note=()=>{
    if(hDone&&cDone)return;
    status(`Đã có ${S.all.length} cơ sở, đang tải thêm ${hDone?'phòng khám, trạm y tế':'bệnh viện'}…`);
  };
  /* hai truy vấn chạy song song; cái nào xong trước hiện trước */
  const hR=hp.then(j=>{if(id===loadId){nh=add(j);hDone=true;note()}},e=>{throw e});
  const cR=cp?cp.then(j=>{if(id===loadId){nc=add(j);cDone=true;note()}},e=>{throw e}):Promise.resolve();
  const [h,c]=await Promise.allSettled([hR,cR]);
  if(id!==loadId)return;
  const msg=r=>r.reason&&r.reason.errors?r.reason.errors.map(x=>x.message).join('; '):(r.reason&&r.reason.message)||'lỗi';
  if(h.status==='rejected'&&c.status==='rejected'){status('Không tải được dữ liệu từ máy chủ OpenStreetMap ('+msg(h)+'). Hãy thử lại sau ít giây hoặc giảm bán kính.',1);return}
  if(h.status==='rejected'){status(`Đã có ${S.all.length} phòng khám, trạm y tế. Chưa tải được bệnh viện (máy chủ bận). Bấm "Kiểm tra" để thử lại.`,1);return}
  if(c.status==='rejected'){status(`Đã có ${S.all.length} bệnh viện. Chưa tải được phòng khám, trạm y tế (máy chủ bận). Bấm "Kiểm tra" để thử lại.`,1);return}
  status(withClinic?`Tìm thấy ${S.all.length} cơ sở y tế trong bán kính ${$('rad').value} km.`:`Tìm thấy ${S.all.length} bệnh viện trong bán kính ${$('rad').value} km. (Trên 30 km chỉ hiển thị bệnh viện.)`);
}

/* ---- Hiển thị ---- */
const MKR=L.canvas({padding:.3});
function visible(){return S.all.filter(f=>!S.off.has(f.tier))}
function render(){
  gMark.clearLayers();
  const v=visible();
  v.forEach(f=>{
    f.m=L.circleMarker([f.lat,f.lng],{renderer:MKR,radius:11,fillColor:TIERS[f.tier].c,fillOpacity:1,color:'#fff',weight:3}).addTo(gMark)
      .bindTooltip(esc(f.name)).on('click',e=>{L.DomEvent.stopPropagation(e);pick(f)});
  });
  const cnt={};S.all.forEach(f=>cnt[f.tier]=(cnt[f.tier]||0)+1);
  $('lg').innerHTML=Object.entries(TIERS).map(([k,t])=>`<div class="lg ${S.off.has(k)?'off':''}" data-k="${k}"><i style="background:${t.c}"></i>${t.n}<span>${cnt[k]||0}</span></div>`).join('');
  document.querySelectorAll('.lg').forEach(e=>e.onclick=()=>{const k=e.dataset.k;S.off.has(k)?S.off.delete(k):S.off.add(k);render()});
  $('lt').textContent=`Cơ sở y tế gần bạn (${v.length})`;
  $('list').innerHTML=v.length?v.slice(0,40).map(f=>`<div class="item ${S.sel?.id===f.id?'sel':''}" data-id="${f.id}" tabindex="0"><i class="dot" style="background:${TIERS[f.tier].c}"></i><div><b>${esc(f.name)}</b><small>${TIERS[f.tier].n} · ${f.d.toFixed(1)} km đường chim bay</small></div><div class="eta">≈ ${fmtT(estS(f.d,effMode(f)))}<small>${MODES[effMode(f)].n}</small></div></div>`).join('')+(v.length>40?`<p class="note" style="margin-top:8px">Hiển thị 40 cơ sở gần nhất; các cơ sở còn lại xem trên bản đồ.</p>`:''):'<p>Không có cơ sở phù hợp bộ lọc.</p>';
  document.querySelectorAll('.item').forEach(e=>{const f=S.all.find(x=>x.id===e.dataset.id);e.onclick=()=>pick(f);e.onkeydown=k=>{if(k.key==='Enter')pick(f)}});
  syncModes();
}
$('modes').innerHTML=Object.entries(MODES).map(([k,m])=>`<button data-m="${k}" class="${k===S.mode?'on':''}"><span>${m.i}</span>${m.n}</button>`).join('');
document.querySelectorAll('#modes button').forEach(b=>b.onclick=()=>{
  if(b.classList.contains('dim'))return;
  if(b.dataset.m!=='ship')S.lastLand=b.dataset.m;
  S.mode=b.dataset.m;
  render();if(S.sel)showDetail();
});

/* ---- Chỉ đường ---- */
async function osrm(p,a,b){
  const r=await fetch(`https://routing.openstreetmap.de/routed-${p}/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson`);
  const j=await r.json();if(j.code!=='Ok')throw(j.code==='NoRoute'||j.code==='NoSegment'?'noroute':0);return j.routes[0];
}
async function pick(f){
  S.sel=f;S.routes=null;gRoute.clearLayers();render();
  const el=document.querySelector('.item.sel');el&&el.scrollIntoView({block:'nearest'});
  showDetail(true);
  /* Đảo thường (không phải Hoàng Sa/Trường Sa) có thể đã nối cầu với đất liền: kiểm tra bằng đường bộ trước khi kết luận phải đi tàu */
  if(needSea(f)&&f.sea===undefined&&!(S.land[0]==='a'||f.land[0]==='a')){
    try{
      const r=await osrm('car',S.loc,f),g=r.geometry.coordinates,s=g[0],e=g[g.length-1];
      /* OSRM hay 'hít' điểm xuất phát vào đường gần nhất (có thể ở đất liền): chỉ tin khi tuyến thật sự bắt đầu/kết thúc sát nơi đã chọn */
      f.sea=!(km(S.loc.lat,S.loc.lng,s[1],s[0])<=3&&km(f.lat,f.lng,e[1],e[0])<=3);
    }catch(e){if(e==='noroute')f.sea=true}
    if(S.sel!==f)return;
    render();showDetail(true);
  }
  if(needSea(f)){S.routes={};showDetail();return}
  const res={};
  await Promise.all(['car','bike','foot'].map(async p=>{try{res[p]=await osrm(p,S.loc,f)}catch(e){res[p]=null}}));
  if(S.sel!==f)return;
  S.routes=res;showDetail();
}
function modeInfo(k){
  const f=S.sel;
  if(k==='ship')return needSea(f)?{d:f.d*1000*1.15,s:estS(f.d,'ship'),g:null}:null;
  const r=S.routes&&S.routes[MODES[k].p];if(!r)return null;
  return{d:r.distance,s:k==='moto'?r.distance/1000/MODES.moto.v*3600:r.duration,g:r.geometry};
}
function drawRoute(){
  gRoute.clearLayers();const f=S.sel,em=effMode(f),m=modeInfo(em);
  if(em==='ship'){
    const ln=[[S.loc.lat,S.loc.lng],[f.lat,f.lng]];
    L.polyline(ln,{color:'#14246b',weight:11,opacity:.9}).addTo(gRoute);
    const pl=L.polyline(ln,{color:'#5ad1ff',weight:5,dashArray:'12 9'}).addTo(gRoute);
    L.circleMarker([f.lat,f.lng],{radius:16,fillColor:TIERS[f.tier].c,fillOpacity:1,color:'#fff',weight:3}).addTo(gRoute);
    pl.bindTooltip(`Tàu biển: ≈ ${fmtD(m.d)} · ≈ ${fmtT(m.s)}`,{permanent:true,sticky:false,direction:'top'}).openTooltip();
    map.fitBounds(pl.getBounds(),{padding:[60,60]});return;
  }
  if(!m){L.polyline([[S.loc.lat,S.loc.lng],[f.lat,f.lng]],{color:'#ffd23f',weight:3,dashArray:'6 8'}).addTo(gRoute);return}
  const ll=m.g.coordinates.map(c=>[c[1],c[0]]);
  L.polyline(ll,{color:'#14246b',weight:13,opacity:.95}).addTo(gRoute);
  const pl=L.polyline(ll,{color:'#ffd23f',weight:6}).addTo(gRoute);
  L.circleMarker([f.lat,f.lng],{radius:16,fillColor:TIERS[f.tier].c,fillOpacity:1,color:'#fff',weight:3}).addTo(gRoute);
  pl.bindTooltip(`${MODES[em].n}: ${fmtD(m.d)} · ${fmtT(m.s)}`,{permanent:true,sticky:false,direction:'top'}).openTooltip();
  map.fitBounds(pl.getBounds(),{padding:[60,60]});
}
function showDetail(loading){
  const f=S.sel,t=f.t,T=TIERS[f.tier],el=$('detail');el.hidden=false;
  const sea=needSea(f),em=effMode(f);
  const web=t.website||t['contact:website'],ph=t.phone||t['contact:phone'],ad=addr(t);
  const cells=Object.keys(MODES).map(k=>{
    const ok=k==='ship'?sea:!sea,m=ok?modeInfo(k):null;
    return`<div data-m="${k}" class="${k===em?'on':''}${ok?'':' dim'}">${MODES[k].i}<b>${!ok?'—':m?(k==='ship'?'≈ ':'')+fmtT(m.s):loading?'…':'≈ '+fmtT(estS(f.d,k))}</b>${m?(k==='ship'?'≈ ':'')+fmtD(m.d):'—'}</div>`}).join('');
  const cur=modeInfo(em);
  const gm=`https://www.google.com/maps/dir/?api=1&origin=${S.loc.lat},${S.loc.lng}&destination=${f.lat},${f.lng}&travelmode=${MODES[em].g}`;
  const msg=sea?'Hai nơi nằm ở các đảo/đất liền khác nhau nên chỉ đi được bằng đường biển. Thời gian là ước tính theo đường thẳng, tốc độ tàu khoảng 25 km/h, chưa tính chờ chuyến và thời tiết; hãy liên hệ cảng, lực lượng quân y hoặc gọi 115 khi khẩn cấp.'
    :loading?'Đang tính đường đi…':cur?`Đường đi đã vẽ trên bản đồ.${em==='moto'?' Xe máy tính theo quãng đường ô tô với tốc độ trung bình 35 km/h.':''}`:'Không tìm được tuyến đường cho phương tiện này; thời gian là ước tính.';
  el.innerHTML=`<h2 style="margin-bottom:0">${esc(f.name)}</h2><span class="tag" style="background:${T.c}">${T.n}</span>
  <div class="times">${cells}</div>
  <p class="note" style="margin-top:8px">${msg}</p>
  <dl><dt>Địa chỉ</dt><dd>${esc(ad||'Chưa có trong dữ liệu OSM')}</dd>
  ${ph?`<dt>Điện thoại</dt><dd>${esc(ph)}</dd>`:''}
  ${t.opening_hours?`<dt>Giờ mở cửa</dt><dd>${esc(t.opening_hours)}</dd>`:''}
  ${t.emergency==='yes'?`<dt>Cấp cứu</dt><dd>Có</dd>`:''}
  ${/^https?:\/\//.test(web||'')?`<dt>Website</dt><dd><a href="${esc(web)}" target="_blank" rel="noopener">${esc(web)}</a></dd>`:''}
  ${t.note?`<dt>Ghi chú</dt><dd>${esc(t.note)}</dd>`:''}
  <dt>Toạ độ</dt><dd>${f.lat.toFixed(5)}, ${f.lng.toFixed(5)}</dd></dl>
  ${sea?'':`<a href="${gm}" target="_blank" rel="noopener"><button class="ghost" type="button">Mở chỉ đường trên Google Maps</button></a>`}`;
  el.querySelectorAll('.times div').forEach(d=>d.onclick=()=>{if(d.classList.contains('dim'))return;document.querySelector(`#modes [data-m="${d.dataset.m}"]`).click()});
  drawRoute();syncModes();
}

render();
