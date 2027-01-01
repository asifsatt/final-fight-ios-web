import random
random.seed(4)
S=[]
a=S.append
# sky and skyline, dusk teal to orange
a('<path fill="url(#sky)" d="M0 0h400v220H0z"/><circle cx="292" cy="86" r="30" fill="#ffe2a0"/><circle cx="292" cy="86" r="44" fill="#ffd27a" opacity=".22"/>')
def tower(x,y,w,c,lit):
    a(f'<path fill="{c}" d="M{x} 232V{y}h{w}v{232-y}z"/>')
    if lit:
        d=''
        for r in range(y+8,214,9):
            for k in range(x+4,x+w-4,7):
                if random.random()<.42: d+=f'M{k} {r}h3v4h-3z'
        a(f'<path fill="{lit}" d="{d}"/>')
for x,y,w in [(150,96,26),(182,70,30),(216,110,22),(242,60,26),(330,92,30),(366,64,34)]: tower(x,y,w,'#3c8f96',None)
a('<path fill="#3c8f96" d="M190 70l7-26 7 26zM250 60l5-20 5 20z"/>')
for x,y,w in [(140,138,34),(178,120,28),(210,144,40),(254,116,32),(290,140,36),(330,126,28),(362,112,38)]: tower(x,y,w,'#17525e','#ffd27a')
# chain-link fence
d=''.join(f'M{x} 150l52 78M{x+52} 150l-52 78' for x in range(120,420,13))
a(f'<g stroke="#0c333c" fill="none"><path stroke-width="1.1" opacity=".75" d="{d}"/><path stroke-width="4" d="M140 150h260M178 146v86M262 146v86M346 146v86"/></g>')
# brick wall at left
a('<path fill="url(#wall)" d="M0 0h148v236H0z"/>')
d='';l=''
for r,y in enumerate(range(0,236,13)):
    d+=f'M0 {y}h148'
    for x in range(-(r%2)*14,148,28):
        if x>0: d+=f'M{x} {y}v13'
    for x in range(-(r%2)*14,148,28):
        if random.random()<.26: l+=f'M{max(x,0)+2} {y+2}h{min(24,146-x) if x>=0 else 10}v9h-{min(24,146-x) if x>=0 else 10}z'
a(f'<path fill="#b9583f" opacity=".55" d="{l}"/><path stroke="#4d160f" stroke-width="2" fill="none" d="{d}"/><path fill="#4d160f" d="M142 0h6v236h-6z"/>')
# window with broken glass
a('<path fill="#33100b" d="M34 92h74v84H34z"/><path fill="#16363d" d="M40 98h62v72H40z"/><path fill="#4fa6ab" d="M40 98h24l-8 20 10 14-26 8zM102 98v30l-16-8 4-22zM40 170v-16l18 6 6 10zM102 170h-22l8-18 14-6z"/><path stroke="#c98a5c" stroke-width="4" fill="none" d="M71 98v72M40 134h62"/><path fill="#d79b6e" d="M28 174h86v8H28z"/>')
# pavement
a('<path fill="url(#road)" d="M0 232h400v88H0z"/><path fill="#c9b9a6" d="M0 230h400v6H0z"/><path stroke="#5f5350" stroke-width="1.6" fill="none" d="M0 262h400M0 296h400M70 236l-34 60M160 236l-14 60M250 236l12 60M340 236l34 60"/>')
# a street lamp's pool of light
a('<ellipse cx="206" cy="284" rx="170" ry="26" fill="#ffd27a" opacity=".22"/>')
# oil drum, whole, behind
def drum(x,y,s,c1,c2):
    a(f'<g transform="translate({x} {y}) scale({s})"><ellipse cx="14" cy="2" rx="56" ry="9" fill="#2b1512" opacity=".5"/><path fill="url(#{c1})" d="M-38-96v92q0 12 38 12t38-12v-92z"/><ellipse cy="-96" rx="38" ry="11" fill="{c2}"/><ellipse cy="-96" rx="31" ry="8" fill="#3a130d"/><path fill="none" stroke="#3a130d" stroke-width="3" opacity=".7" d="M-38-64q0 11 38 11t38-11M-38-34q0 11 38 11t38-11"/><path fill="none" stroke="#fff" stroke-width="1.6" opacity=".35" d="M-38-67q0 11 38 11t38-11M-38-37q0 11 38 11t38-11"/></g>')
drum(312,272,.98,'rust','#e2874a')
drum(366,290,1.06,'steel','#8cc3c4')
# broken drum: two halves and splinters, with what was inside
a('<g transform="translate(206 290)"><ellipse cx="6" cy="6" rx="86" ry="12" fill="#2b1512" opacity=".5"/>'
  '<path fill="url(#rust)" d="M-70-6l8-44 10 12 8-18 9 20 11-12 2 42q-20 12-48 0z"/><path fill="#8a3418" d="M-70-6q24 12 48 0v6q-24 12-48 0z"/><path fill="none" stroke="#3a130d" stroke-width="2.4" d="M-66-28q20 9 42 0"/>'
  '<path fill="url(#rust)" d="M36-2l4-28 9 8 8-16 8 20 10-8 1 24q-20 10-40 0z"/><path fill="#8a3418" d="M36-2q20 10 40 0v5q-20 10-40 0z"/>'
  # plate and roast chicken
  '<ellipse cx="4" cy="2" rx="46" ry="11" fill="#9fb9bd"/><ellipse cx="4" cy="-1" rx="46" ry="11" fill="#fff"/><ellipse cx="4" cy="-2" rx="35" ry="7.5" fill="#d9e6e6"/>'
  '<path fill="url(#roast)" d="M-26-8q-2-27 24-31 27-3 34 18 3 13-10 16-32 5-48-3z"/><path fill="#ffcf73" opacity=".85" d="M-17-22q5-12 20-13 9 0 11 3-17 0-25 13z"/><path fill="#7c2f0c" opacity=".55" d="M-25-8q24 7 47 2 11-2 10-12 5 13-10 17-28 5-47-3z"/>'
  '<path fill="url(#roast)" d="M18-16q12-15 24-9 7 6-3 14-12 7-23 4z"/><path fill="#fff" d="M41-21l12-8q1-6 6-4 4 2 1 6 5 0 4 5-3 4-8 1l-11 7z"/><path fill="none" stroke="#7c2f0c" stroke-width="2" d="M17-12q-2-9 8-14"/>'
  '<path fill="#3aa04a" d="M-36-3q-9-7-3-12 5 1 6 6 3-5 9-3-1 7-7 10zM30 1q4-6 11-4 1 5-5 7z"/></g>')
# lead pipe in the foreground
a('<g transform="translate(64 292) rotate(-14)"><ellipse cx="6" cy="12" rx="64" ry="4" fill="#2b1512" opacity=".5"/><path fill="url(#pipe)" d="M-56-5H54v11H-56z"/><path fill="#4a6b72" d="M46-8h16v17H46zM-62-8h12v17h-12z"/><path fill="#fff" opacity=".6" d="M-48-2.6h92v1.8h-92z"/></g>')
g='<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#1d6673"/><stop offset=".55" stop-color="#e58a4e"/><stop offset="1" stop-color="#ffc46b"/></linearGradient><linearGradient id="wall" x2="1" y2="0"><stop stop-color="#7c2b1d"/><stop offset="1" stop-color="#a34530"/></linearGradient><linearGradient id="road" x2="0" y2="1"><stop stop-color="#a39386"/><stop offset="1" stop-color="#75655f"/></linearGradient><linearGradient id="rust" x2="1" y2="0"><stop stop-color="#7a2a12"/><stop offset=".3" stop-color="#f09a55"/><stop offset=".55" stop-color="#c9592a"/><stop offset="1" stop-color="#641f0e"/></linearGradient><linearGradient id="steel" x2="1" y2="0"><stop stop-color="#1f4c55"/><stop offset=".3" stop-color="#a9dad8"/><stop offset=".55" stop-color="#4f949b"/><stop offset="1" stop-color="#153a43"/></linearGradient><linearGradient id="roast" x2="0" y2="1"><stop stop-color="#f0a03c"/><stop offset="1" stop-color="#a8480f"/></linearGradient><linearGradient id="pipe" x2="0" y2="1"><stop stop-color="#d4e6e8"/><stop offset="1" stop-color="#58787f"/></linearGradient></defs>'
svg=g+'\n'+'\n'.join(S)
looks='<button data-look="classic">Classic</button><button data-look="hd">HD</button><button data-look="enhanced">Enhanced</button>'
html=open('page.html').read().replace('@@SVG@@',svg).replace('@@LOOKS@@',looks)
open('../index.html','w').write(html)
# icon: the meal in front of the wall
open('icon.svg','w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="120 196 176 124" preserveAspectRatio="xMidYMid slice" width="512" height="512">'+svg+'</svg>')
