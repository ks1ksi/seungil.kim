// Each radius is one horizontal row from the crown to the jaw, in sprite pixels.
// Ear templates sit behind the forehead. Eye spacing is measured from the nose.
export const cuts = [
 {key:'A',name:'찹쌀볼',r:[6,8,10,11,11,12,12,13,13,14,14,14,14,14,13,12,10,7],ear:'round',outer:12,coat:'honey',brow:'bean',gap:6,eyes:17,bib:0,lines:2,tuft:0},
 {key:'B',name:'첫 치즈',r:[8,9,9,10,10,11,11,11,12,12,12,12,11,10,9,6],ear:'kitten',outer:10,coat:'toast',brow:'classic',gap:5,eyes:17,bib:1,lines:2,tuft:0},
 {key:'C',name:'아깽이',r:[5,7,8,9,10,10,11,11,11,12,12,12,12,12,11,10,9,7,4],ear:'baby',outer:11,coat:'apricot',brow:'dashes',gap:5,eyes:17,bib:3,lines:1,tuft:1},
 {key:'D',name:'왕만두',r:[7,10,11,12,13,14,14,15,15,15,15,15,14,13,11,8],ear:'soft',outer:12,coat:'milk',brow:'split',gap:7,eyes:17,bib:4,lines:1,tuft:0},
 {key:'E',name:'솜사탕',r:[5,8,10,11,11,12,12,13,13,13,14,14,13,14,13,12,9,7,4],ear:'big',outer:13,coat:'honey',brow:'m',gap:6,eyes:16,bib:1,lines:2,tuft:2},
 {key:'F',name:'젤리콩',r:[6,8,10,11,12,13,13,13,13,13,13,12,11,9,6],ear:'puff',outer:11,coat:'peach',brow:'bean',gap:6,eyes:18,bib:2,lines:0,tuft:0},
 {key:'G',name:'사진 속 치즈',r:[4,6,8,9,10,10,11,11,12,12,12,12,12,11,10,9,8,6,4],ear:'classic',outer:11,coat:'copper',brow:'fine',gap:5,eyes:16,bib:5,lines:2,tuft:0},
 {key:'H',name:'네모식빵',r:[9,11,12,13,13,13,13,13,13,13,13,13,13,13,13,12,11,9],ear:'step',outer:12,coat:'toast',brow:'square',gap:6,eyes:17,bib:2,lines:1,tuft:0},
 {key:'I',name:'꼬마 도트',r:[7,9,9,9,10,10,10,10,10,10,9,9,7],ear:'tiny',outer:9,coat:'arcade',brow:'mini',gap:5,eyes:18,bib:0,lines:0,tuft:0},
 {key:'J',name:'쫑긋이',r:[6,8,9,10,11,11,11,12,12,12,12,12,11,10,9,7,4],ear:'high',outer:12,coat:'ginger',brow:'m',gap:6,eyes:17,bib:3,lines:2,tuft:0},
 {key:'K',name:'호박빵',r:[4,7,8,10,11,12,12,13,13,13,13,13,13,13,12,12,11,10,8,6],ear:'round',outer:11,coat:'pumpkin',brow:'split',gap:6,eyes:16,bib:4,lines:1,tuft:3},
 {key:'L',name:'한쪽 접힌 귀',r:[5,7,9,10,11,12,12,13,13,13,13,13,12,11,10,8,6],ear:'classic',other:'fold',outer:12,coat:'apricot',brow:'drop',gap:5,eyes:17,bib:0,lines:2,tuft:0},
 {key:'M',name:'군밤',r:[4,6,7,8,9,9,10,10,11,11,11,11,10,10,9,8,6,4],ear:'soft',outer:10,coat:'maple',brow:'fine',gap:5,eyes:17,bib:1,lines:1,tuft:1},
 {key:'N',name:'복슬치즈',r:[6,8,10,11,12,12,13,13,14,14,14,13,14,13,12,12,10,8,5],ear:'fluff',outer:13,coat:'milk',brow:'classic',gap:6,eyes:16,bib:3,lines:2,tuft:4},
 {key:'O',name:'크림빵',r:[7,9,10,11,11,12,12,13,13,13,14,14,14,13,13,12,11,9,6],ear:'puff',outer:10,coat:'peach',brow:'heart',gap:6,eyes:17,bib:5,lines:0,tuft:0},
 {key:'P',name:'요다 모드',r:[5,8,10,11,12,12,12,13,13,13,13,13,12,11,9,7,4],ear:'flat',outer:17,coat:'ginger',brow:'bean',gap:6,eyes:17,bib:1,lines:2,tuft:0},
]

export const ears = {
 round:['.tt','.ttt','.tfft','.tfppt','.tfppph','.thpppsh','..hpshhh','..hhhhh'],
 kitten:['tt','ttt','tfph','tfpph','hfppph','hpfphhh','ahhhhhhh'],
 baby:['..tt','..tft','.ttfft','.tfpppt','.tfpppph','.hhpshhhh','..hahhhhhh'],
 soft:['.tt','.tttt','.tffpt','.tfppph','.hppsphh','..hahhhh'],
 big:['ttt','ttftt','ttffpt','htppppt','hpfpppph','ahpffpshh','.ahppshhhh','..hahhhhh'],
 puff:['.tt','.tttt','.tfppt','thfppph','ahpphhhh','.ahhhhhh'],
 classic:['.t','.ttt','.ttft','.tfppt','.tfpppt','.hppppph','..hppsahh','..haahhhh','...ahhhhh'],
 step:['ttt','ttttt','htffftt','htpppht','ahppphhh','ahhhhhhh'],
 tiny:['tt','tttt','hppph','hhpphh','ahhhhh'],
 high:['..t','..tt','..ttt','..tfft','.ttpppt','.htppppt','.hpfppphh','happppshh','hahsahhhh','aahhhhhhh','ahhhhhhhh'],
 fluff:['.tt','.tttt','tttfftt','.htfpppt','.hfppppth','.hffpppsh','..hftfshhh','..hahhhhhh'],
 fold:['....tttt','..ttttttt','.ttffffthh','ttffppppah','htffppaaah','ahppaaahhh','.aaahhhhhh'],
 flat:['ttttt','.tttttttt','..hppppptth','...hppppshh','....hahhhhhh','.....ahhhhh'],
 lean:['tt','.tttt','.ttfftt','.htfppptt','..hfppppph','...hpppsah','....ahhhhhh'],
}

// k = pupil, x = catchlight, u = warm reflected light, g/l = iris. Both
// catchlights face the same light source. The far eye narrows in three-quarter view.
export const looks = [
 {name:'반짝 호박눈',eye:['.kkk.','kxkkk','kkkkk','kkkku','.ulu.'],mouth:'w',blush:1},
 {name:'콩알눈',eye:['kkk','kxk','kkk','uku'],mouth:'dot',blush:2,wide:1},
 {name:'올리브눈',mirror:true,eye:['.kkk.','gxxkk','gkkkk','gkkkl','.glg.'],mouth:'sweet',blush:0},
 {name:'초롱초롱',eye:['..kkk..','.kxkkk.','kxxkkkk','kkkkkkk','kkkkkxk','.ukklu.','..ulu..'],mouth:'small',blush:1,dy:-1},
 {name:'웃는 눈',eye:['.kkk.','kk.kk','k...k'],mouth:'happy',blush:2},
 {name:'졸린 눈',eye:['.....','kkkkk','.kkk.','.ugg.'],mouth:'w',blush:0},
 {name:'메롱',eye:['.kk.','kxkk','kkkk','.uu.'],mouth:'blep',blush:2},
 {name:'별을 본 눈',eye:['.kkkk.','kkxkkk','kxxxkk','kkxkkk','ukkkku','.ullu.'],mouth:'happy',blush:1,dy:-1},
 {name:'동그란 호기심',eye:['.kkk.','kxkkk','kkkkk','.uku.'],mouth:'o',blush:0,dy:-1},
 {name:'방긋 윙크',eye:['.kkk.','kxkkk','kkkkk','ukkku','.ulu.'],mouth:'grin',blush:2,wink:true},
 {name:'순한 풀잎눈',mirror:true,eye:['..kkkk','.gxkkk','gkkkkl','.ggll.'],mouth:'w',blush:0},
 {name:'빼꼼',eye:['.kkkk.','kxxkkk','kkkkkk','ukkkku','.ullu.'],mouth:'dot',blush:1,side:true},
]

export const picks = ['A01','B03','C04','D02','E01','F07','G11','H12','I02','J10','K08','L01','M03','N04','O05','P06']
export const idFor = (cut,look)=>cut.key+String(look+1).padStart(2,'0')
export const ids = cuts.flatMap(c=>looks.map((_,i)=>idFor(c,i)))
export function spec(id) {
  const cut=cuts.find(c=>c.key===id[0]), look=looks[Number(id.slice(1))-1]
  if (!cut || !look || !ids.includes(id)) throw new RangeError('Unknown Cheese portrait '+id)
  return {cut,look}
}
