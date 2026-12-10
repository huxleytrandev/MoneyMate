from pathlib import Path
from xml.etree import ElementTree as ET
from PIL import Image, ImageDraw, ImageFont
import math, sys

root = Path(sys.argv[1])
folder = root / 'docs' / 'diagrams' / 'current'
ns = '{http://www.w3.org/2000/svg}'
font_dir = Path('C:/Windows/Fonts')
previews = []
for source in sorted(folder.glob('*.svg')):
    tree = ET.parse(source).getroot()
    width, height = int(tree.attrib['width']), int(tree.attrib['height'])
    image = Image.new('RGB', (width, height), 'white')
    draw = ImageDraw.Draw(image)
    for node in tree:
        tag = node.tag.replace(ns, '')
        attrs = node.attrib
        if tag == 'rect':
            if '%' in attrs.get('width',''):
                continue
            x,y,w,h = [float(attrs.get(key, 0)) for key in ('x','y','width','height')]
            draw.rounded_rectangle((x,y,x+w,y+h), radius=float(attrs.get('rx',0)), fill=attrs.get('fill','white'), outline=attrs.get('stroke'), width=1)
        elif tag == 'text':
            size = int(attrs.get('font-size',16))
            font = ImageFont.truetype(str(font_dir / ('arialbd.ttf' if attrs.get('font-weight')=='700' else 'arial.ttf')),size)
            draw.text((float(attrs['x']), float(attrs['y'])),node.text or '',font=font,fill=attrs.get('fill','#18332f'),anchor='ls')
        elif tag == 'polyline':
            points = [tuple(map(float, item.split(','))) for item in attrs['points'].split()]
            draw.line(points,fill=attrs.get('stroke','#52786c'),width=int(attrs.get('stroke-width',2)))
            if attrs.get('marker-end'):
                x,y=points[-1];px,py=points[-2];angle=math.atan2(y-py,x-px)
                draw.polygon([(x,y),(x-12*math.cos(angle)+5*math.sin(angle),y-12*math.sin(angle)-5*math.cos(angle)),(x-12*math.cos(angle)-5*math.sin(angle),y-12*math.sin(angle)+5*math.cos(angle))],fill='#52786c')
    image.save(source.with_suffix('.png'))
    thumbnail=image.copy()
    thumbnail.thumbnail((620,690))
    previews.append((source.stem,thumbnail))

sheet=Image.new('RGB',(1320,math.ceil(len(previews)/2)*760),'#f5f7f6')
draw=ImageDraw.Draw(sheet)
font=ImageFont.truetype(str(font_dir/'arialbd.ttf'),21)
for index,(name,thumb) in enumerate(previews):
    x=20+(index%2)*660;y=20+(index//2)*760
    draw.text((x,y),name,font=font,fill='#18332f')
    sheet.paste(thumb,(x,y+40))
sheet.save(Path(sys.argv[2]))
print(f'Rendered {len(previews)} PNG diagrams and contact sheet.')
