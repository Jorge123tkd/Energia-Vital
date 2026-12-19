'use strict';
// Original 12-second canvas scene. Background, typography and foreground are separate planes.
const Scene=(()=>{
 const base=document.createElement('canvas');base.width=1920;base.height=1080;const g=base.getContext('2d');
 let seed=96;function rand(){seed=(seed*16807)%2147483647;return seed/2147483647}
 const polygon=(points,fill,c=g)=>{c.fillStyle=fill;c.beginPath();points.forEach(([x,y])=>c.lineTo(x,y));c.closePath();c.fill()};
 function grad(y,end,colors){let gr=g.createLinearGradient(0,y,0,end);colors.forEach((v,i)=>gr.addColorStop(i/(colors.length-1),v));return gr}
 function backdrop(){
 g.fillStyle=grad(0,700,['#195362','#6e9b9a','#ffc581','#ff985f']);g.fillRect(0,0,1920,1080);
 const bloom=g.createRadialGradient(1280,416,30,1280,416,690);bloom.addColorStop(0,'#ffec9f');bloom.addColorStop(.44,'#ffbc7985');bloom.addColorStop(1,'#ffbf7400');g.fillStyle=bloom;g.fillRect(0,0,1920,840);
 for(let i=0;i<92;i++){let x=rand()*2220-300,y=rand()*450;g.fillStyle='rgba(255,211,169,'+(rand()*.22)+')';g.beginPath();g.ellipse(x,y,rand()*335,1+rand()*6,-.034,0,Math.PI*2);g.fill()}
 g.fillStyle='#fff1c1';g.beginPath();g.arc(1270,415,93,0,Math.PI*2);g.fill();
 function mountain(y,color,snow=false){
  let a=[],k=0;for(let x=0;x<=1920;x+=5){
   let pos=x/1920*(y.length-1),i=Math.floor(pos),r=pos-i;k=k*.87+(rand()-.5)*13;
   let h=y[i]*(1-r)+(y[i+1]??0)*r+k;a.push([x,h])
  }
  polygon(a.concat([[1920,1080],[0,1080]]),color);
  if(snow)for(let i=3;i<a.length;i+=2)if(a[i][1]>a[i-2][1]){
   const [x,v]=a[i];polygon([a[i-2],a[i],[x+18+rand()*90,v+30+rand()*108],[x+rand()*8,v+22]],'#ffc99239')
  }
 }
 mountain([412,351,428,460,315,447,498,475,547,516,578,520,455,508,385,459,332,452,405,400],'#ba8270',true);
 mountain([426,388,486,407,501,526,617,566,630,574,638,534,493,544,411,452,358],'#786975',true);
 mountain([386,350,486,548,513,592,619,656,674,638,564,589,503,548,431],grad(405,746,['#254b5a','#537678']));
 g.fillStyle=grad(670,975,['#edb785','#759d95','#164252']);g.fillRect(0,670,1920,410);
 for(let i=0;i<1450;i++){let x=rand()*1920,y=670+rand()*300;g.fillStyle=Math.abs(x-1260)<rand()*240?'#ffdd9880':'#effaf62e';g.fillRect(x,y,rand()*65+2,rand()*2.7)}
 mountain([405,428,513,541,590,649,691,703,774,858,935,886,885,748,693,609,584,495,454,421,352],'#245158');
 function pine(x,y,h,col){
  g.fillStyle=col;g.fillRect(x-h*.014,y-h,h*.028,h+5);
  for(let j=0;j<9;j++){let w=h*(.044+j*.014)*(1+rand()*.32);let b=y-h+h*(.18+j*.09);polygon([[x-w,b],[x,b-.2*h],[x+w,b],[x,b-h*.03]],col)}
 }
 for(let i=0;i<270;i++){let x=rand()*1920,d=Math.abs(x-1020)/1000;pine(x,1050-490*d+rand()*65,26+rand()*93,'#133b42')}
 mountain([564,616,684,746,804,894,935,1022,928,890,828,766,688,640,501],grad(500,1020,['#133b42','#091e27']));
 for(let i=0;i<125;i++){let x=rand()*1920,d=Math.abs(x-1000)/1000;pine(x,1230-420*d,60+rand()*310,'#0b242b')}
 for(let i=0;i<15;i++)pine(rand()*270,935+rand()*190,330+rand()*470,'#091d24');
 for(let i=0;i<14;i++)pine(1700+rand()*255,1012+rand()*100,270+rand()*460,'#081c24');
 mountain([1030,1010,1020,945,961,900,872,889,953,980,965,1021,987],'#08191e');
 for(let i=0;i<64000;i++){g.fillStyle=rand()>.5?'#fff1cf0b':'#0016270f';g.fillRect(rand()*1920,rand()*1080,1.4,1.4)}
 }
 backdrop();
 function draw(c,t,front){
  if(!front){
   c.drawImage(base,0,0);c.strokeStyle='#13303b';c.lineWidth=3;
   for(let i=0;i<6;i++){c.beginPath();let x=180+i*68+t*55,y=218-i*14+Math.sin(i+t*.6)*30,w=8+5*Math.sin(i+t*4);c.moveTo(x-15,y-w);c.quadraticCurveTo(x-4,y-w,x,y);c.quadraticCurveTo(x+6,y-w-4,x+16,y-w);c.stroke()}return;
  }
  c.save();c.translate(960+Math.sin(t*.55)*12,0);
  let ink='#091c21';c.fillStyle=ink;
  polygon([[-50,640],[-73,764],[-109,893],[-65,898],[-3,741],[15,699],[55,771],[79,886],[117,892],[91,737],[60,610]],ink,c);
  c.beginPath();c.ellipse(-98,887,38,12,-.1,0,7);c.ellipse(107,886,33,12,.1,0,7);c.fill();
  c.beginPath();c.moveTo(-29,412);c.bezierCurveTo(-64,375,-43,302,1,300);c.bezierCurveTo(52,295,62,369,32,412);c.lineTo(100,453);c.lineTo(125,573);c.lineTo(113,678);c.lineTo(88,678);c.lineTo(83,577);c.lineTo(68,543);c.lineTo(72,687);c.lineTo(-78,677);c.lineTo(-71,540);c.lineTo(-96,597);c.lineTo(-89,654);c.lineTo(-116,671);c.lineTo(-136,590);c.lineTo(-103,457);c.closePath();c.fill();
  c.beginPath();c.moveTo(-62,438);c.lineTo(-44,394);c.lineTo(50,400);c.lineTo(63,439);c.lineTo(40,463);c.fillStyle='#17343a';c.fill();
  c.fillStyle='#11343a';c.beginPath();c.roundRect(-72,444,142,191,34);c.fill();c.lineWidth=7;c.strokeStyle='#0a2026';c.stroke();
  c.fillStyle='#172d34';c.beginPath();c.roundRect(-63,504,124,104,17);c.fill();c.stroke();
  c.fillStyle='#b88752';c.fillRect(-21,521,42,11);
  c.strokeStyle='#ebaf76';c.lineWidth=3;c.beginPath();c.moveTo(18,305);c.quadraticCurveTo(60,322,43,382);c.moveTo(65,428);c.lineTo(100,453);c.lineTo(120,555);c.stroke();
  c.restore();
 }
 return draw;
})();
