# A phone-like photo of the blank sample form: tilted, on a table, with soft light and a shadow.
import cv2, numpy as np
from pathlib import Path
from playwright.sync_api import sync_playwright
W=Path(__file__).parent
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome'); g=b.new_page(viewport={'width':1400,'height':1980}); g.goto('http://localhost:3011/sample-form.svg'); g.screenshot(path=W/'form.png'); b.close()
f=cv2.imread(str(W/'form.png')).astype(np.float32); H,V=2400,1800; rng=np.random.default_rng(3)
y,x=np.mgrid[0:H,0:V].astype(np.float32)
grain=cv2.GaussianBlur(rng.standard_normal((H,V)).astype(np.float32),(0,0),sigmaX=90,sigmaY=1.2); grain/=grain.std()
plank=np.floor(x/1)*0+np.sin(y/290*np.pi)**60*-22
wood=np.stack([62+grain*6,92+grain*8,132+grain*10],2)+plank[...,None]
src=np.float32([[0,0],[1400,0],[1400,1980],[0,1980]]); dst=np.float32([[262,236],[1530,318],[1462,2150],[150,2052]])
M=cv2.getPerspectiveTransform(src,dst); page=cv2.warpPerspective(f*.955,M,(V,H),flags=cv2.INTER_AREA); m=cv2.warpPerspective(np.ones((1980,1400),np.float32),M,(V,H))
sh=cv2.GaussianBlur(np.roll(m,(26,20),(0,1)),(0,0),22)[...,None]
im=wood*(1-.55*sh); im=im*(1-m[...,None])+page*m[...,None]
light=1.06-.22*np.hypot((x-600)/V,(y-700)/H); im=im*light[...,None]*np.array([.965,.99,1.0]); im+=rng.standard_normal(im.shape)*1.6
cv2.imwrite(str(W/'form-photo.jpg'),np.clip(im,0,255).astype(np.uint8),[1,92])
