"""Ghép nhãn vòng 360° cho chai: giữa là mặt trước chụp thật (nắn thẳng dải xanh), phần khuất là nhãn dựng lại theo nhãn trong sheet."""
import sys, numpy as np, cv2
import os
R=os.environ.get('GOC_3D','dao-tao/3d')+'/nhan-phang/'; RA=os.environ.get('OUT','/tmp/nhan/ra/')
def lam(ten, x0, x1, full, yB, y0, luon=40):
    a=cv2.imread(R+ten+'/truoc.png').astype(np.float32); H,W=a.shape[:2]
    hsv=cv2.cvtColor(a.astype(np.uint8),cv2.COLOR_BGR2HSV)
    xanh=((hsv[...,0]>40)&(hsv[...,0]<85)&(hsv[...,1]>105)&(hsv[...,2]<245)).astype(np.uint8)
    xanh=cv2.morphologyEx(xanh,cv2.MORPH_CLOSE,np.ones((25,25),np.uint8))
    xs=[];ys=[]
    for x in range(x0-20,x1+20,8):
        c=xanh[int(H*.72):int(H*.95),x]; r=np.where(np.convolve(c,np.ones(60),'valid')>=58)[0]
        if len(r): xs.append(x); ys.append(r[0]+int(H*.72))
    xs=np.array(xs);ys=np.array(ys); co=np.polyfit(xs,ys,2)
    for _ in range(4):
        e=np.abs(np.polyval(co,xs)-ys); k=e<max(4,np.percentile(e,75)); co=np.polyfit(xs[k],ys[k],2)
    canh=np.polyval(co,np.arange(W)); print(ten,'dải xanh mép',canh[x0],'giữa',canh[(x0+x1)//2],'phải',canh[x1],'lệch',np.abs(np.polyval(co,xs)-ys).mean())
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32); s=(canh-yB).astype(np.float32)[None,:]
    sy=yy+s*np.clip((yy-y0)/(yB-y0),0,None)
    n=cv2.remap(a,xx,np.clip(sy,0,H-1),cv2.INTER_LANCZOS4)
    v=cv2.imread(RA+ten+'__vong.png').astype(np.float32)
    # màu dải xanh và nền trắng của phần dựng lại = đúng màu ở mép mặt thật
    def mau(x): 
        d=n[yB+60:yB+110,x-12:x+12].reshape(-1,3); t=n[60:yB-60,x-12:x+12].reshape(-1,3); t=t[t.min(1)>215] if (t.min(1)>215).any() else t
        return np.median(d,0),np.median(t,0)
    (dl,tl),(dr,tr)=mau(x0+20),mau(x1-20)
    return a,n,v,dl,tl,dr,tr,canh
def ghep(ten,x0,x1,full,yB,y0,luon=46):
    a,n,v,dl,tl,dr,tr,canh=lam(ten,x0,x1,full,yB,y0); H,W=n.shape[:2]
    print(' màu dải',dl.round(),dr.round(),'trắng',tl.round(),tr.round())
    o=np.zeros((H,full,3),np.float32); tam=full//2; fx0=tam-W//2+x0; fx1=tam-W//2+x1
    rong=full-(fx1-fx0); v=cv2.resize(v,(rong,H),interpolation=cv2.INTER_AREA)
    # tô lại nền trắng + dải của vòng cho khớp hai mép
    t=np.linspace(0,1,rong)[None,:,None]; 
    dai=dr*(1-t)+dl*t; 
    goc=np.median(v[yB+20:yB+60,5:40].reshape(-1,3),0)
    m=np.clip((v-goc)/(255-goc),0,1).max(2,keepdims=True)
    v[yB:]=(dai*(1-m)+255*m)[yB:]
    kl=np.median(n[yB+5:yB+14,x0+15:x0+40].reshape(-1,3),0); kr=np.median(n[yB+5:yB+14,x1-40:x1-15].reshape(-1,3),0)
    v[yB:yB+19]=(kr*(1-t)+kl*t)
    tr2=tr*(1-t)+tl*t; nen=np.minimum(1,v[:yB]/252.)
    mep=np.minimum(np.linspace(0,1,rong),np.linspace(1,0,rong)); w=np.clip(1-mep/0.10,0,1)[None,:,None]
    v[:yB]=v[:yB]*(1-w)+nen*np.clip(tr2,0,255)*w
    vi=(np.arange(rong)+fx1)%full; o[:,vi]=v
    o[:,fx0:fx1]=n[:,x0:x1]
    # làm mềm hai mép nối
    for i in range(luon):
        k=(i+.5)/luon; k=k*k*(3-2*k)
        L=fx0+i; Rr=fx1-1-i
        bl=v[:,-1].copy(); br=v[:,0].copy()
        o[:,L]=o[:,L]*k+bl*(1-k); o[:,Rr]=o[:,Rr]*k+br*(1-k)
    o=np.clip(o,0,255).astype(np.uint8); cv2.imwrite(RA+ten+'__360.png',o); print(' ->',o.shape)
ghep('sp07-bogaru',255,1368,4027,1688,300)
ghep('sp18-bencid-100',135,1371,3878,1810,200)
