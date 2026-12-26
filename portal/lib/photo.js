/* أدوات صور مشتركة: ضغط الصورة قبل الرفع وملء روابط الصور الموقّعة */
/* يفتح الكاميرا أو الاستوديو (اختيار متعدد). opts.capture=true يفرض الكاميرا فقط */
window.pickPhoto=function(cb,opts){opts=opts||{};const i=document.createElement('input');i.type='file';i.accept='image/*';if(opts.capture)i.setAttribute('capture','environment');else i.multiple=true;i.onchange=async()=>{for(const f of [...i.files])await cb(f)};i.click()}
window.compressPhoto=async function(file,max=1600){
  const bmp=await createImageBitmap(file,{imageOrientation:'from-image'}).catch(()=>null)
  let w,h,src;if(bmp){w=bmp.width;h=bmp.height;src=bmp}else{src=await new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=no;im.src=URL.createObjectURL(file)});w=src.width;h=src.height}
  const k=Math.min(1,max/Math.max(w,h)),cv=document.createElement('canvas');cv.width=Math.round(w*k);cv.height=Math.round(h*k)
  cv.getContext('2d').drawImage(src,0,0,cv.width,cv.height)
  return new Promise(ok=>cv.toBlob(ok,'image/jpeg',0.8))}
window.hydrateImgs=async function(sb,bucket,root){
  const imgs=[...root.querySelectorAll('img[data-ph]')].filter(i=>!i.getAttribute('src'))
  await Promise.all(imgs.map(async i=>{const {data}=await sb.storage.from(bucket).createSignedUrl(i.dataset.ph,3600);if(data)i.src=data.signedUrl}))}
