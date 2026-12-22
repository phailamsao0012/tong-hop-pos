// Dựng các mặt nhãn chưa có ảnh chụp: chữ lấy nguyên từ thẻ nhãn trong bài học (sheet công ty), màu và khuôn theo mặt thật của chính sản phẩm.
import { createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path';
const require = createRequire('/opt/node22/lib/node_modules/');
let pw; try { pw = require('playwright'); } catch { pw = createRequire(process.env.GLTF||'/tmp/gltf/')('playwright'); }
const R=(process.env.GOC_3D||'dao-tao/3d')+'/nhan-phang/', OUT=process.env.OUT||'/tmp/nhan/ra/'; fs.mkdirSync(OUT,{recursive:true});
const F=(process.env.GLTF||'/tmp/gltf/')+'node_modules/';
const b64=(p,m)=>`data:${m};base64,`+fs.readFileSync(p).toString('base64');
const img=p=>b64(R+p,'image/png');
const font=(fam,file,w,range='')=>`@font-face{font-family:${fam};src:url(${b64(F+file,'font/woff2')});font-weight:${w};${range}}`;
const VN='unicode-range:U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB;';
const M='@fontsource-variable/montserrat/files/montserrat-', Q='@fontsource/questrial/files/questrial-';
const css=font('M',M+'latin-wght-normal.woff2','100 900','unicode-range:U+0000-00FF,U+2000-206F;')+font('M',M+'latin-ext-wght-normal.woff2','100 900','unicode-range:U+0100-0101,U+0104-010F,U+0112-0127;')+font('M',M+'vietnamese-wght-normal.woff2','100 900',VN)
 +font('Q',Q+'latin-400-normal.woff2','400','unicode-range:U+0000-00FF,U+2000-206F;')+font('Q',Q+'vietnamese-400-normal.woff2','400',VN)+`
*{box-sizing:border-box;margin:0} body{background:transparent;font-family:Q,M,sans-serif;color:#1d1d1f}
.mat{position:relative;overflow:hidden;background:#fbfcfa}
.hop{padding:0 60px} .dau{position:absolute;left:0;right:0}
h3{font:800 calc(var(--p)*1.12)/1.05 M;letter-spacing:.5px;color:#fff;text-align:center;text-transform:uppercase;padding:24px 20px;background:var(--g)}
h3.tron{border-radius:34px 34px 0 0} .khung{border:4px solid var(--c1);border-top:0;padding:26px 40px 30px}
p{font-size:var(--p,50px);line-height:1.24} b{font-family:M;font-weight:800;font-size:.94em}
.ke{display:flex;align-items:baseline;font-size:var(--p,50px);line-height:1.34} .ke i{flex:1;border-bottom:4px dotted #888;margin:0 10px}
.chan{position:absolute;left:0;right:0;bottom:0;background:var(--g);color:#fff;text-align:center}
.gmp{position:absolute;z-index:2}`;
const GMP=img('sp01-gentadox/phai.png');
const huyHieu=(w,style)=>`<div class="gmp" style="width:${w}px;height:${w}px;clip-path:circle(46.5%);background:url(${GMP});background-size:${1406*w/215}px auto;background-position:-${1080*w/215}px -${30*w/215}px;${style}"></div>`;
const ke=(a,b)=>`<div class="ke"><span>${a}</span><i></i><span>${b}</span></div>`;
// Hông hộp theo khuôn hông phải GENTADOX thật
const hong=({w,h,g,c1,p=50,muc,cuoi})=>[w,h,`<div class="mat" style="width:${w}px;height:${h}px;--g:${g};--c1:${c1};--p:${p}px">
<div style="position:absolute;top:150px;left:0;right:0;height:26px;background:var(--g)"></div>${huyHieu(215,'right:46px;top:36px')}
<div class="hop" style="position:absolute;top:254px;left:0;right:0">${muc.map(([t,b],i)=>i===0?`<h3 class="tron">${t}</h3><div class="khung">${b}</div>`:`<h3 style="margin-top:36px">${t}</h3><div style="padding:22px 4px 0">${b}</div>`).join('')}</div>
<div class="chan" style="height:${Math.round(h*.172)}px;display:flex;flex-direction:column;align-items:center;justify-content:center"><div style="font:800 84px/1 M">Hotline: 0968 68 1302</div><div style="font:700 34px/1 M;margin-top:44px">${cuoi||'CHỈ DÙNG TRONG THÚ Y'}</div></div></div>`];
// Nắp và đáy: nền màu thương hiệu, tên cắt từ mặt trước thật
const nap=({w,h,g,ten,phu,xoay})=>[w,h,`<div class="mat" style="width:${w}px;height:${h}px;background:${g};color:#fff;text-align:center;display:flex;flex-direction:column;justify-content:center;align-items:center"><div style="${xoay?'transform:rotate(180deg);':''}padding:0 120px">${ten}${phu?`<div style="font:700 74px/1.32 M;margin-top:70px">${phu}</div>`:''}</div></div>`];
// Mặt sau túi, gói: khung như mặt sau túi BỔ ĐẬM ĐẶC thật
const LOGO=img('sp12-bo-dam-dac/sau.png');
const logo=w=>`<div style="width:${w}px;height:${w*1.02}px;background:url(${LOGO});background-size:${1474*w/238}px auto;background-position:-${140*w/238}px -${18*w/238}px;border-radius:26px;box-shadow:0 0 0 8px #fff"></div>`;
const tui=({w,h,nen,g,c1,p=32,ten,trai,phai,duoi,kl,lech=[0,0,0,0]})=>{const [tp,rt,bt,lf]=lech;
 const hop=(t,b)=>`<div style="border-radius:22px;border:4px solid var(--c1);overflow:hidden;background:#fff;margin-bottom:26px"><div style="background:var(--g);color:#fff;font:800 calc(var(--p)*1.08)/1.05 M;text-align:center;padding:calc(var(--p)*.42) 8px">${t}</div><div style="padding:calc(var(--p)*.45) calc(var(--p)*.6) calc(var(--p)*.6)">${b}</div></div>`;
 return [w,h,`<div class="mat" style="width:${w}px;height:${h}px;--g:${g};--c1:${c1};--p:${p}px;background:${nen}">
 <div style="position:absolute;left:${lf}px;right:${rt}px;top:${tp}px;bottom:${bt}px;background:#fdfefd;overflow:hidden;border-radius:${tp?18:0}px">
 <div style="height:290px;background:var(--g);display:flex;align-items:center;gap:44px;padding:0 60px;color:#fff">${logo(200)}<div style="flex:1;text-align:center;font:900 italic 104px/1.02 M;font-synthesis:style">${ten}</div></div>
 <div style="display:flex;gap:26px;padding:34px 40px 0"><div style="flex:1;min-width:0">${trai.map(x=>hop(...x)).join('')}</div><div style="flex:1;min-width:0">${phai.map(x=>hop(...x)).join('')}</div></div>
 <div style="padding:0 40px">${duoi.map(x=>hop(...x)).join('')}</div>
 <div style="text-align:center;font:800 62px/1 M;color:var(--c1);margin-top:14px">HOTLINE: 0968.681.302</div>
 <div class="chan" style="height:150px;display:flex;align-items:center;justify-content:space-between;padding:0 60px;font:800 40px/1 M"><span>CHỈ DÙNG TRONG ${kl[1]||'CHĂN NUÔI'}</span><span>${kl[0]}</span></div></div></div>`]};
const li=a=>a.map(x=>`<p style="margin-bottom:8px">- ${x}</p>`).join('');
const XL='linear-gradient(100deg,#0f7a45,#7cc142)', XLd='linear-gradient(100deg,#0f6b3a,#3f9a46)', NV='linear-gradient(100deg,#1b2f86,#2a4db0)';
const catTen=(p,W,x,y,cw,ch,out)=>`<div style="width:${out}px;height:${out*ch/cw}px;background:url(${img(p)});background-size:${W*out/cw}px auto;background-position:-${x*out/cw}px -${y*out/cw}px;margin:0 auto"></div>`;
const chanChiDinh='<p>- Không sử dụng trên vật nuôi nhạy cảm với các thành phần hoạt chất và tá dược của thuốc.</p><p>- Không dùng thuốc cho động vật bị rối loạn chức năng gan, thận.</p>';

const mat={}; const them=(k,v)=>{mat[k]=v};
them('sp03-flodoxy/phai',hong({w:1406,h:2048,g:XLd,c1:'#0f6b3a',p:40,muc:[
 ['Thành phần: <span style="font-weight:500;text-transform:none">Mỗi g có chứa</span>',ke('Doxycycline','100mg')+ke('Florfenicol','50mg')],
 ['Công dụng','<p>Đặc trị hen CRD ghép E.coli, hen khẹc ghép bạch lỵ, ORT, Coryza sưng phù đầu, CRD ghép tụ huyết trùng, phân xanh, phân trắng, E.coli kéo màng, nhiễm trùng huyết, viêm ruột tiêu chảy ở gia súc, gia cầm. Sưng phù đầu, phó thương hàn, tiêu chảy, viêm phổi trên gia súc.</p>'],
 ['Liều lượng và cách dùng','<p><b>Gà, vịt, cút:</b> 1g/ 8-10kg thể trọng, hoặc 1g/ 1,5-2 lít nước (1g/ 0,75-1kg thức ăn).</p><p><b>Heo, bê, nghé, cừu, dê:</b> 1g/ 10-15kg thể trọng, hoặc 1g/ 1-1,5 lít nước (1g/ 1kg thức ăn).</p><p>Dùng liên tục 3-5 ngày.</p>']]}));
them('sp05-oxytetra-50/phai',hong({w:1378,h:2048,g:NV,c1:'#1b2f86',p:52,cuoi:'THUỐC KÊ ĐƠN - CHỈ DÙNG TRONG THÚ Y',muc:[
 ['Chống chỉ định',chanChiDinh],
 ['Thời gian ngưng sử dụng thuốc','<p>- Thịt: 21 ngày trước khi giết mổ.</p><p style="margin-top:26px"><b>THỜI GIAN DÙNG:</b> 3-5 ngày, chia 2 lần mỗi ngày.</p><p style="margin-top:26px"><b>BẢO QUẢN:</b> Nơi khô ráo, thoáng mát, dưới 30°C, tránh ánh sáng trực tiếp.</p><p style="margin-top:26px"><b>KLT:</b> 500g (5 gói x 100g)</p>']]}));
them('sp05-oxytetra-50/trai',hong({w:1378,h:2048,g:NV,c1:'#1b2f86',p:46,muc:[
 ['Thành phần','<p>Mỗi g có chứa:</p>'+ke('Oxytetracycline HCl','500mg')+ke('Tá dược vừa đủ','1g')],
 ['Công dụng','<p>Trị nhiễm trùng đường hô hấp, tiêu hoá, tiết niệu, dây rốn trên bê, lợn, gia cầm do vi khuẩn nhạy cảm với Oxytetracycline.</p>'],
 ['Liều dùng và cách sử dụng','<p><b>Bê, lợn:</b> 4-12g cho 100kg thể trọng/ngày.</p><p><b>Gia cầm:</b> 4-10g cho 100kg thể trọng/ngày.</p><p>Hoà nước uống hoặc trộn thức ăn.</p>']]}));
const chu=(t,s,m,st='')=>`<div style="white-space:nowrap;font:900 ${s}px/1.05 M;color:${m};${st}">${t}</div>`;
them('sp03-flodoxy/tren',nap({w:2048,h:1914,g:'linear-gradient(120deg,#0f6b3a,#3f9a46)',xoay:1,ten:chu('BIONANOVET',150,'#fff')+chu('FLO-DOXY(HN)',215,'#f7e600','margin-top:26px'),phu:'ĐẶC TRỊ VIÊM PHỔI, HEN KHẸC CRD GHÉP<br>E.COLI TỤ TRÙNG, VIÊM RUỘT TIÊU CHẢY,<br>NHIỄM TRÙNG HUYẾT'}));
them('sp03-flodoxy/duoi',nap({w:2048,h:1914,g:'linear-gradient(120deg,#0f6b3a,#3f9a46)',ten:chu('BIONANOVET',120,'#fff')+chu('FLO-DOXY(HN)',200,'#f7e600','margin-top:22px')}));
them('sp01-gentadox/duoi',nap({w:2048,h:1946,g:'linear-gradient(120deg,#0f7a45,#5fae4a)',ten:chu('GENTADOX',250,'#d9e63a')}));
them('sp05-oxytetra-50/duoi',nap({w:2048,h:1961,g:'linear-gradient(160deg,#1b2f86,#3158b8)',ten:chu('OXYTETRA 50',230,'#fff')}));
const bac='linear-gradient(135deg,#d9dcde 0%,#f4f5f6 18%,#cfd3d6 38%,#eef0f1 58%,#c9cdd1 80%,#eceeef 100%)';
them('sp03-flodoxy/goi-sau',tui({w:1644,h:2048,nen:bac,g:XLd,c1:'#0f6b3a',p:34,ten:'<span style="font-size:60px">BIO NANOVET</span><br>FLO-DOXY(HN)',lech:[210,150,150,150],
 trai:[['THÀNH PHẦN','<p>Mỗi g có chứa:</p>'+ke('Doxycycline','100mg')+ke('Florfenicol','50mg')],['NGƯNG THUỐC','<p>Thịt: 5 ngày. Sữa: 3 ngày.</p>'],['BẢO QUẢN','<p>Nơi khô ráo, thoáng mát, dưới 30°C, tránh ánh sáng.</p>']],
 phai:[['CÔNG DỤNG','<p>Trị hen CRD ghép E.coli, ORT, Coryza sưng phù đầu, tụ huyết trùng, phân xanh, phân trắng, viêm ruột tiêu chảy, phó thương hàn, viêm phổi.</p>']],
 duoi:[['LIỀU DÙNG (3-5 ngày)','<p><b>Gà, vịt, cút:</b> 1g/ 8-10kg thể trọng, hoặc 1g/ 1,5-2 lít nước.</p><p><b>Heo, bê, nghé, cừu, dê:</b> 1g/ 10-15kg thể trọng, hoặc 1g/ 1-1,5 lít nước.</p>']],kl:['100g','THÚ Y']}));
them('sp05-oxytetra-50/goi-sau',tui({w:1556,h:2048,nen:bac,g:NV,c1:'#1b2f86',p:34,ten:'OXYTETRA 50',lech:[170,90,130,90],
 trai:[['THÀNH PHẦN','<p>Mỗi g có chứa:</p>'+ke('Oxytetracycline HCl','500mg')],['NGƯNG THUỐC','<p>Thịt: 21 ngày trước khi giết mổ.</p>'],['BẢO QUẢN','<p>Nơi khô ráo, thoáng mát, dưới 30°C, tránh ánh sáng.</p>']],
 phai:[['CÔNG DỤNG','<p>Trị nhiễm trùng hô hấp, tiêu hoá, tiết niệu, dây rốn trên bê, lợn, gia cầm do vi khuẩn nhạy cảm với Oxytetracycline.</p>']],
 duoi:[['LIỀU DÙNG (3-5 ngày, chia 2 lần/ngày)','<p><b>Bê, lợn:</b> 4-12g cho 100kg thể trọng/ngày.</p><p><b>Gia cầm:</b> 4-10g cho 100kg thể trọng/ngày.</p>']],kl:['100g','THÚ Y']}));
const XT='linear-gradient(100deg,#0d5a36,#1f7a45)';
them('sp08-detox-power/sau',tui({w:1514,h:2048,nen:'#f3f5f2',g:XT,c1:'#0d5a36',p:36,ten:'<span style="color:#ff8a3c">DETOX</span> POWDER',
 trai:[['CHỈ TIÊU CHẤT LƯỢNG',ke('Methionine (min)','5.000mg')+ke('Sorbitol (min)','35.000mg')+ke('Vitamin C','85-350mg')+ke('Choline','550-2.500mg')],['LIỀU LƯỢNG','<p>- Hoà nước: 1g/ 1-2 lít.</p><p>- Trộn thức ăn: 1kg/ 1,5 tấn.</p><p>- Định kỳ 2-3 lần/tuần, hoặc hằng ngày khi phải điều trị kháng sinh dài ngày.</p>']],
 phai:[['CÔNG DỤNG','<p>- Hỗ trợ giải độc gan, thận cho vật nuôi.</p><p style="margin-top:14px">- Bảo vệ gan thận trước độc tố nấm mốc, kháng sinh.</p><p style="margin-top:14px">- Kích thích chuyển hoá, cải thiện sinh trưởng.</p>'],['QUY CÁCH','<p>Túi bột 1kg.</p>']],
 duoi:[['BẢO QUẢN & LƯU Ý','<p>Nơi khô mát, tránh ánh sáng chiếu trực tiếp. Không chứa kháng sinh, hoocmon; không cần ngưng sử dụng trước khi giết mổ.</p>']],kl:['1KG']}));
const XN='linear-gradient(100deg,#2f8f2f,#8cc63f)';
them('sp10-nutrimax/sau',tui({w:1378,h:2048,nen:'linear-gradient(180deg,#d9dcde 0,#eef0f1 10%,#f7f8f8 20%,#f4f5f5 100%)',g:XN,c1:'#2f8f2f',p:31,ten:'NUTRI MAX',lech:[330,60,170,60],
 trai:[['CHỈ TIÊU TRONG 1KG',[['Vitamin A','750.000UI'],['Vitamin D3','125.000UI'],['Vitamin E','985mg'],['Vitamin B1','3.000mg'],['Vitamin B2','2.000mg'],['Vitamin B6','2.000mg'],['Lysine','8.000mg'],['Methionine','2.500mg'],['Valine','3.000mg'],['Axit glutamic','6.000mg'],['Bacillus spp','10⁹CFU'],['Mangan','200-800mg'],['Đồng','600-900mg'],['Kẽm','2.000-3.500mg']].map(x=>ke(...x)).join('')]],
 phai:[['CÔNG DỤNG','<p>Tăng chuyển hoá, kích thích tăng trưởng, săn chắc, nở mông vai, da lông bóng. Bổ sung vitamin, axit amin, khoáng tăng miễn dịch.</p>'],['LIỀU LƯỢNG','<p><b>Gia cầm:</b> 80-100g/ 1.000 gà, dùng 3 tuần trước xuất bán.</p><p><b>Heo:</b> 1g/ 1kg thức ăn, 3-4 lần/tuần, hoặc liên tục 3-4 tuần trước xuất bán.</p>']],
 duoi:[],kl:['500G']}));
const XC='linear-gradient(100deg,#0f6a35,#2f8a3f)';
them('sp14-gluco-k-c/sau',tui({w:1525,h:2048,nen:'#f4f6f3',g:XC,c1:'#0f6a35',p:38,ten:'<span style="color:#ffb14a">GLUCO K C</span>',
 trai:[['CHỈ TIÊU CHẤT LƯỢNG',ke('Vitamin B1 (min)','250mg/kg')+ke('Vitamin C (min)','400mg/kg')+ke('Vitamin K3 (min)','25mg/kg')+ke('Natri','7,5-15%')+ke('Kali','1,5-2,5%')+'<p>Chất mang dextrose vừa đủ.</p>'],['LIỀU LƯỢNG','<p>1g/ 3-5kg thể trọng, tương ứng 1g/ 1 lít nước.</p>']],
 phai:[['CÔNG DỤNG','<p>- Giải nhiệt, nâng cao thể trạng khi thời tiết nắng nóng.</p><p style="margin-top:12px">- Nâng cao sức đề kháng.</p><p style="margin-top:12px">- Hỗ trợ khi nhiễm cầu trùng, Gumboro, tiêu chảy, hô hấp.</p><p style="margin-top:12px">- Giảm stress khi thời tiết thay đổi, giảm chết nóng, sốc nhiệt.</p>']],
 duoi:[['BẢO QUẢN & LƯU Ý','<p>Nơi khô ráo, thoáng mát, tránh ánh sáng trực tiếp, nhiệt độ không quá 30°C. Không chứa kháng sinh, hoocmon.</p>']],kl:['TCCS 07:2025/HN']}));
const XA='linear-gradient(100deg,#1d2f8f,#2a49b5)';
them('sp17-allzyme/sau',tui({w:1525,h:2048,nen:'#f1f3f8',g:XA,c1:'#1d2f8f',p:37,ten:'ALL ZYM <span style="color:#ff5a4e">NEW</span>',
 trai:[['TRONG 1KG CÓ CHỨA',ke('Lactobacillus spp','10⁹CFU')+ke('Bacillus spp','10⁹CFU')+ke('Saccharomyces spp','10⁹CFU')+'<p>Chất mang glucose vừa đủ 1kg.</p>'],['CHỦNG VI SINH','<p><i>Lactobacillus acidophilus, Bacillus subtilis, Saccharomyces cerevisiae.</i></p>']],
 phai:[['CÔNG DỤNG','<p>- Bổ sung vi sinh vật có lợi, ngừa tiêu chảy cho heo, gia cầm.</p><p style="margin-top:12px">- Kích thích tiêu hoá, hấp thu triệt để thức ăn.</p><p style="margin-top:12px">- Hạn chế mùi hôi phân, cải thiện môi trường trại.</p>']],
 duoi:[['LIỀU LƯỢNG VÀ CÁCH DÙNG','<p>Pha nước: 1g/ 2 lít. Trộn thức ăn: <b>Heo con</b> 100g/ 20kg; <b>Heo nái, heo thịt</b> 100g/ 50kg; <b>Gà, vịt, ngan, cút</b> 100g/ 40kg. Dùng liên tục suốt thời gian nuôi.</p>']],kl:['1KG']}));
// Chai: phần nhãn vòng sau (ghép với mặt trước thật ở bước ghép)
const cot=(ds,p,c1)=>`<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:34px">${ds.map(([t,b])=>`<div style="border:4px solid #b9bdc2;border-radius:30px;padding:26px 30px;background:#fff"><div style="font:800 calc(var(--p)*1.1)/1.1 M;color:${c1};margin-bottom:14px">${t}</div>${b}</div>`).join('')}</div>`;
const chai=({w,h,yBand,band,c1,p,cots,hang})=>[w,h,`<div class="mat" style="width:${w}px;height:${h}px;--p:${p}px;background:#fbfcfb"><div style="display:flex;gap:40px;padding:70px 60px 0">${cots.map(c=>cot(c,p,c1)).join('')}</div><div style="position:absolute;left:0;right:0;top:${yBand}px;bottom:0;background:${band};color:#fff;display:flex;align-items:center;justify-content:space-around;font:700 40px/1.35 M;text-align:center">${hang.map(x=>`<div>${x}</div>`).join('')}</div></div>`];
const pp='CÔNG TY TNHH NÔNG NGHIỆP<br>MEGATECH VIỆT NAM';
them('sp07-bogaru/vong',chai({w:2914,h:2048,yBand:1688,band:'#2f8a3c',c1:'#c0392b',p:44,hang:['CHỈ DÙNG TRONG THÚ Y',pp,'Hotline: 0968 68 1302'],cots:[
 [['CÔNG DỤNG:',li(['Dùng khi vật nuôi nhiễm độc tố nấm mốc, dùng kháng sinh, sulfamid liều cao dài ngày, ngộ độc hoá chất, suy giảm chức năng gan, thận.','Nâng cao chức năng gan, thận, mật.','Cải thiện tiêu hoá, tăng thèm ăn.','Bảo vệ, phục hồi tế bào gan, đào thải độc tố.'])]],
 [['BẢO QUẢN:','<p>Nơi khô mát, tránh ánh sáng trực tiếp.</p>'],['QUY CÁCH:','<p>Chai 1 lít, dung dịch uống.</p>'],['LƯU Ý:','<p>Dùng được suốt quá trình nuôi.</p>']],
 [['THÀNH PHẦN (trong 1 lít):',ke('Lysine (min)','1.000 mg')+ke('Methionine (min)','500 mg')+ke('Sorbitol','500 g')+ke('Dung môi vừa đủ','1 lít')],['LIỀU DÙNG:','<p><b>Gà, vịt, ngan, cút, bồ câu:</b> 1ml/ 1-2 lít nước (1ml/ 10kg thể trọng).</p><p><b>Trâu, bò, lợn, dê:</b> 1ml/ 2-4 lít nước (1ml/ 20kg thể trọng).</p><p>Đang mắc bệnh: dùng liều gấp đôi.</p>']]]}));
them('sp18-bencid-100/vong',chai({w:2637,h:2048,yBand:1810,band:'#1f8a3f',c1:'#c0392b',p:42,hang:['CHỈ DÙNG TRONG THÚ Y',pp,'Hotline: 0968 68 1302'],cots:[
 [['LIỀU DÙNG (pha với 10 lít nước):',[['Không có dịch','20-25 ml'],['Đang có dịch','33-40 ml'],['Xe, lò ấp, máy ấp','20 ml'],['Khử trùng trứng','10 ml'],['Khử trùng nước','5 ml'],['Xác, phân, hố sát trùng','70 ml']].map(x=>ke(...x)).join('')+'<p style="margin-top:16px">Không có dịch: phun 5-7 ngày/lần. Có dịch: ngày 1-2 lần, liên tục 3-5 ngày.</p>'],['CHÚ Ý:','<p>- Có thể phun khi chuồng, xe đang có vật nuôi.</p><p>- Tránh để thuốc tiếp xúc với da, niêm mạc mắt.</p><p>- Để xa tầm tay trẻ em.</p>']],
 [['THÀNH PHẦN (trong 1.000 ml):',ke('Benzalkonium chloride','100.000 mg')+ke('Glutaraldehyde','150.000 mg')],['CÔNG DỤNG:','<p>Sát trùng phổ rộng với virus, vi khuẩn, Mycoplasma, nấm: cúm gia cầm, Gumboro, thương hàn, bạch lỵ, cúm heo, lở mồm long móng, phó thương hàn, tụ huyết trùng.</p>'],['QUY CÁCH:','<p>Chai 1 lít, dung dịch dùng ngoài.</p>']]]}));
const chi=process.argv[2]; const br=await pw.chromium.launch(); const pg=await br.newPage({viewport:{width:3000,height:2100}});
for(const [k,[w,h,html]] of Object.entries(mat)){ if(chi&&!k.includes(chi)) continue;
 await pg.setContent(`<style>${css}</style>${html}`); await pg.evaluate(()=>document.fonts.ready);

 const co=await pg.evaluate(()=>{const m=document.querySelector('.mat');if(!m.querySelector('p'))return 0;const c=m.querySelector('.chan')||m.lastElementChild;const hl=[...m.querySelectorAll('div')].find(e=>e.children.length===0&&e.textContent.startsWith('HOTLINE'));
  let p=parseFloat(getComputedStyle(m).getPropertyValue('--p'));const day=()=>{let mx=0;for(const e of m.querySelectorAll('p,h3,.ke,.khung,[style*="border-radius:22px"],[style*="border-radius:30px"]'))if(!c.contains(e))mx=Math.max(mx,e.getBoundingClientRect().bottom);if(hl)mx=Math.max(mx,hl.getBoundingClientRect().bottom);let tr=[...m.querySelectorAll('.ke span,h3,p')].some(e=>e.scrollWidth>e.clientWidth+1&&e.clientWidth>0);const xau=[...m.querySelectorAll('.ke')].some(e=>e.getBoundingClientRect().height>p*1.5);return tr||xau?1e9:mx};
  while(p<92){m.style.setProperty('--p',(p+1)+'px');p+=1;if(day()>c.getBoundingClientRect().top-46){p-=1;m.style.setProperty('--p',p+'px');break}}return p});
 const f=OUT+k.replace('/','__')+'.png'; await pg.locator('.mat').first().screenshot({path:f});
 const tran=await pg.evaluate(()=>{const m=document.querySelector('.mat'),c=m.querySelector('.chan')||m.lastElementChild,r=c.getBoundingClientRect();let mx=0;for(const e of m.querySelectorAll('p,h3,.ke,.khung'))if(!c.contains(e))mx=Math.max(mx,e.getBoundingClientRect().bottom);return [Math.round(mx),Math.round(r.top)]});
 console.log(k,'cỡ',co,w+'x'+h,'chữ tới',tran[0],'chân từ',tran[1]); }
await br.close();
