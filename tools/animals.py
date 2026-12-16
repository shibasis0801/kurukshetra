"""Implicit surfaces for living animals. Local forward is +X. All dimensions in metres."""
import numpy as np
from math import sin,cos,pi
from skimage.measure import marching_cubes
import fast_simplification as fs
from pathlib import Path
step=.023
origin=np.array([-2.9,-.12,-1.28],np.float32)
ext=np.array([3.72,4,1.28],np.float32)
shape=np.ceil((ext-origin)/step).astype(int)
data=bytearray()
def sculpt(animal):
    sdf=np.full(shape,1.5,np.float32)
    def ell(x,y,z,rx,ry,rz,a=0,b=.055,cut=False):
        c,s=cos(a),sin(a)
        p=np.array([x,y,z]); bounds=np.array([abs(rx*c)+abs(ry*s),abs(ry*c)+abs(rx*s),rz])+b*2.2+.045
        lo=np.maximum(0,np.floor((p-bounds-origin)/step).astype(int))
        hi=np.minimum(shape,np.ceil((p+bounds-origin)/step).astype(int))
        sub=tuple(slice(i,j) for i,j in zip(lo,hi))
        X,Y,Z=np.ogrid[sub]
        X=(X.astype('f')*step+origin[0]-x)
        Y=(Y.astype('f')*step+origin[1]-y)
        Z=(Z.astype('f')*step+origin[2]-z)
        u=(X*c+Y*s)/rx;v=(Y*c-X*s)/ry
        d=(np.sqrt(u*u+v*v+(Z/rz)**2)-1)*min(rx,ry,rz)
        w=sdf[sub]
        if cut:w=-w
        h=np.maximum(b-np.abs(d-w),0.)/b
        sdf[sub]=(np.minimum(w,d)-h*h*(b*.25))*(-1 if cut else 1)
    if animal=='horse':
        ell(-.11,1.228,0,.806,.39,.33,-.025)
        ell(-.19,1.16,0,.554,.351,.337,0,.10)
        ell(-.64,1.245,0,.356,.402,.35,-.16,.137)
        ell(.414,1.284,0,.361,.402,.305,.36,.17)
        ell(.607,1.545,0,.502,.249,.209,1.034,.14)
        ell(.659,1.739,0,.422,.198,.14,1.226,.082)
        ell(.824,1.909,0,.291,.173,.181,.21,.06)
        ell(1.033,1.835,0,.276,.172,.163,-.76,.051)
        ell(1.188,1.726,0,.228,.113,.119,-.986,.045)
        ell(1.283,1.565,0,.137,.09,.122,-.74,.04)
        ell(1.244,1.504,0,.091,.059,.089,-.63,.024)
        ell(1.347,1.521,0,.096,.012,.134,.29,.014,True)
        for s in [-1,1]:
            ell(.852,2.073,.097*s,.126,.044,.04,1.624,.018)
            ell(.882,2.096,.102*s,.086,.026,.021,1.712,.009,True)
            ell(1.05,1.862,s*.144,.084,.051,.035,-.31,.012)
            ell(1.083,1.84,s*.168,.043,.031,.031,-.33,.012,True)
            ell(1.331,1.602,s*.083,.046,.023,.035,.7,.014,True)
            ell(.932,1.794,s*.107,.13,.112,.083,-.27,.024)
            ell(.598,1.622,s*.187,.284,.058,.041,1.05,.032)
            # Four independent planted feet with cannon, pastern and fetlock.
            t=s*.089
            ell(-.59,1.09,s*.212,.419,.247,.152,1.363,.07)
            ell(-.512,.977,s*.221,.268,.164,.14,.87,.046)
            ell(-.601+t*.44,.72,s*.208,.297,.099,.102,.88+t,.061)
            ell(-.758+t,.523,s*.204,.106,.089,.087,.397,.032)
            ell(-.775+t,.351,s*.201,.192,.051,.06,1.48+t,.037)
            ell(-.776+t,.176,s*.204,.074,.072,.068,.1,.032)
            ell(-.716+t,.076,s*.201,.097,.077,.09,-.46,.015)
            ell(.44,1.17,s*.207,.377,.167,.127,1.211,.064)
            ell(.416,.932,s*.203,.244,.121,.099,-1.503,.045)
            ell(.427-t*.65,.701,s*.21,.275,.073,.08,-1.52+t*1.8,.039)
            ell(.437-t,.465,s*.212,.109,.067,.074,1.33,.022)
            ell(.416-t,.31,s*.209,.178,.043,.055,1.468,.028)
            ell(.406-t,.157,s*.214,.067,.057,.064,.21,.026)
            ell(.456-t,.071,s*.219,.09,.075,.084,-.437,.013)
    else:
        ell(-.21,1.907,0,1.844,.967,.887,.038,.155)
        ell(-.61,2.207,0,1.29,.804,.856,.011,.21)
        ell(-1.109,1.941,0,.852,.79,.862,.13,.217)
        ell(.843,2.023,0,.859,.91,.852,.03,.243)
        ell(1.441,2.334,0,.746,.753,.689,.306,.131)
        ell(1.88,2.286,0,.485,.59,.537,.18,.105)
        for s in [-1,1]:
            ell(1.655,2.82,s*.255,.481,.405,.369,.333,.131)
            ell(2.074,2.478,s*.418,.225,.151,.105,-.358,.055)
            ell(2.149,2.407,s*.472,.095,.065,.057,-.56,.02,True)
            ell(1.894,1.924,s*.312,.37,.218,.202,-.471,.069)
            ell(1.349,2.227,s*.704,.556,.647,.158,.19,.098)
            ell(1.462,2.533,s*.689,.472,.342,.19,-.084,.038)
            for end in [-1,1]:
                x=-.141+end*1.207
                t=.155*s*end
                ell(x+t*.27,1.638,s*.53,.539,.862,.37,.08+t*.73,.196)
                ell(x+t*.63,1.077,s*.54,.299,.591,.288,.02+t,.111)
                ell(x+t,.874,s*.534,.293,.296,.259,.118,.065)
                ell(x+t*1.26,.536,s*.543,.239,.517,.251,.1+t,.088)
                ell(x+.047+t*1.53,.206,s*.537,.342,.254,.297,-.174,.115)
        for j in range(42):
            t=j/41
            r=.32-.223*t**.52
            ell(2.047+.46*sin(t*2.87)+.735*t**6,2.34-2.16*sin(t*1.643)+.302*t**9,.21*t**3,r*1.14,r*1.19,r,0,.048)
    verts,faces,_,_=marching_cubes(sdf,level=0,spacing=(step,step,step),allow_degenerate=False)
    verts+=origin
    verts[:,1]=np.maximum(0,verts[:,1])
    for target in [24500,2450,230]:
        v,f=fs.simplify(verts,faces,target_count=target,agg=6)
        a,b,c=v[f].transpose(1,0,2)
        if np.sum(a*np.cross(b,c))<0:f=f[:,::-1]
        data.extend(np.array([len(v),f.size],'<u4').tobytes())
        data.extend(np.round(v*5000).astype('<i2').tobytes())
        data.extend(f.astype('<u2').tobytes())
        print(animal,target,len(f))
for animal in ['horse','elephant']:sculpt(animal)
Path('src/animals.bin').write_bytes(data)
