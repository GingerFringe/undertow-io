// Words that may not be part of a captain's name. Not nice to read, but somebody has to.
// Mild ones (hell, damn, ass, crap, bastard) are allowed on purpose.
//
// Spell a word once, in small letters without accents. The filter itself catches capitals, accents, numbers and signs
// used as letters, letters from other alphabets, repeated letters, gaps and stars.

/** So bad that they count anywhere, even spread over several words. */
export const WORST = `
fuck fvck phuck fuxk fxck nigger nigga nigguh niqqer niqqa nibba faggot chingchong sandnigg
`;

/** These count inside a longer word too, but not where two harmless words meet ("was hit"). A star: only by itself. */
export const BAD = `
kcuf reggin* toggaf niglet* niglets* fck fcuk fucc* phuk* fuk* fuq* niger* nigg* nigra* niga* fagot* fagg* cunt kunt* rapist* rapists* rapeyou killyourself kys* heilhitler siegheil whitepower
hitler adolfh nazi* nazis* neonazi kkk* 1488* 14words holocaust auschwitz jihad* isis* pedo* pedophil paedophil childporn kidporn lolicon
shotacon incest* molest rape* raped* raping* necrophil bestiality
fag* fags* faggy dyke* dykes* tranny trannie shemale ladyboy homo* homos* lesbo* poofter sodomite*
retard* retards* retarded tard* fucktard libtard spastic* spaz* mongoloid cripple*
chink* chinks* chinky gook* gooks* spic* spics* spick* kike* kikes* wetback beaner paki* pakis* coon* coons* jigaboo
porchmonkey raghead towelhead sandmonkey camelfucker kaffir kaffer kafir* darkie* darky* golliwog gyppo* pikey* honky*
honkey* redskin* squaw* injun* jap* japs* nip* nips* slanteye zipperhead gippo* wop* wops* dago* dagos* heeb* hymie*
yid* yids* abo* abos* boong* negro* negroes* negroid sambo* jungleb* pickaninny uncletom goyim* zog*
shit shyt* sht* shite* bitch biatch bytch btch* beotch whore hoe* hoes* slut skank* thot* twat* wank* wanker* wankers* wanking* cocksuck
cock* cocks* bigcock mycock dick* dicks* dickhead bigdick mydick dickpic suckmy suckdick eatmy penis vagina vajayjay
pussy pussies puss1* clit* clits* clitoris dildo buttplug butthole anal* anus* asshole arsehole asswipe blowjob handjob
rimjob footjob cum* cums* cumming cumshot cumslut jizz* jism* spunk* semen* boner* bonerz* tits* titties titty* boob*
boobs* boobies* booby* bigboob nutsack ballsack scrotum testicle penetrat* ejaculat masturbat fap* fapping* orgasm orgy* porn hentai milf*
gangbang creampie deepthroat bukkake prostitut hooker* horny* dogging* motherf* mofo* stfu* gtfo* milfs* onlyfans
puta* putas* puto* putos* hijueputa hijodeputa hdp* pendejo pendeja cabron culero culiao maricon marica* maricas* mierda
verga* vergas* pinga* conchatumadre conchetumare conchasumadre ctm* gilipollas chingar chingada chingatumadre joder* sudaca* negrata polla* follar
caralho caralh* porra* buceta viado* viados* foder* fodase fdp* filhodaputa merda* cuzao arrombado piroca punheta
putain merde* connard connasse salope encule enculer niquer* niquetamere ntm* batard* pede* tapette* bougnoule negre*
negresse* youpin bicot* pute* putes* couille
hurensohn hure* huren* fotze arschloch wichser schlampe scheisse scheiss* ficken ficker* fick* fickdich missgeburt
schwuchtel kanake kanacke neger* nutte* spast* spasti* judensau
cazzo cazzi* vaffanculo puttana stronzo stronza minchia frocio froci* ricchione coglione porcodio diocane dioporco
kanker* kankerhoer klootzak hoer* hoeren* neuken kutwijf kut* tyfus* flikker* nikker*
kurwa chuj* chuju* huj* pierdol jebac jebany* pizda skurwysyn skurwiel cwel* ciota* czarnuch* spierdalaj wypierdalaj
kurva* kokot* jebat* zmrd* buzerant* curak* fasz* geci* buzi* picsa kocsog baszd* bazmeg pula* muie* futut* bozgor
poponar* jebem jebemti jebiga jebise kurac* picka* pickamaterina peder* siptar ustasa*
blyat* blyad* bliad* blyatt* suka* cyka* sukablyat pizdec pizdets huilo huylo xuilo nahui* nahuy* naxui* yobana yebat* ebat*
pidor* pidar* pidoras pidaras mudak* gandon* dolboeb zalupa khokhol* hohol* churka* zhid* zhyd* shlyuha
orospu siktir* sikik* sikerim aminakoyim aminakoy amk* yarrak yarak* ibne* kahpe pezevenk gavat* sikeyim orospucocugu
sharmouta sharmuta sharmoota kosomak kusomak kusumak ksmk* kosomk* qahba* kahba* 9ahba* zebi* nikmok nikomok manyak*
koskesh kosskesh jende* kunkesh madarjende kharkosde
madarchod maderchod motherchod behenchod bhenchod bhnchod bhosdike bhosdi bhosadi bhosdk chutiya chutiye chutia* gandu*
harami* bsdk* lavde* lawde* chamar* bhangi* khanki* randwa* thevidiya punda* kunna*
caonima* nmsl* cnm* shabi* ssibal* sibal* byungsin* gaesaekki* kichigai* manko* chinko* omanko*
ngentot kontol memek* pepek* pukimak* bangsat jancok jancuk anjing* anjeng* lonte* bencong* keling*
putangina tangina* tanginamo gago* gagu* ulol* pokpok* kantot* puke*
malaka* malakas* gamoto* gamisou poustis* pousti* poutana kariola
fitta* fitte* knulla* knull* kuk* ludder* hore* horunge vittu* vitun* kusipaa kyrpa* huora* perse* neekeri mutakuono
hotnot* poes* naai* kont*
хуй* хуи* хуя* хуе* хуё* хуйло охуе нахуй похуй пизд ебат ебан ебал* ебло* еблан ебуч уеб* уёб* заеб выеб наеб долбоеб бляд
блят* блять* бля* сука* суки* сучка* пидор пидар підар педик* педераст мудак мудил* гандон залуп* шлюх курва* хохол* хохлы* чурка*
чурки* жид* жиды* хач* хачи* нигер негр* негры* москаляку*
μαλακα μαλακια γαμω γαμησ γαμημ πουστη* πουστ* μουνι* πουτανα καριολα καριολη
كس* كسمك كسامك كساختك شرموط قحبه قحبة عرص* خول* زب* زبي* نيك* منيوك طيز* عاهره عاهرة
کیر* کیری* کسکش کس* جنده کونی* مادرجنده
זונה* בןזונה שרמוטה כוסאמק כוסאמא כושי* מניאק*
मादरचोद भेनचोद बहनचोद भोसड़ भोसड चूतिय गांडू रंडी* लौड़ा* लौडा* लंड* हरामी* चमार* भंगी*
মাগি* খানকি চুদ* ஓத்தா* புண்டை தேவிடியா
傻逼 傻屄 傻b 煞笔 沙比 操你 肏 草泥马 草你 艹 你妈逼 你妈b 尼玛* 他妈 去死 鸡巴 雞巴 屌 婊 贱人 賤人 支那 黑鬼 狗日 王八蛋 杂种 雜種 强奸 強姦 幹你 干你娘 屄 臭逼
死ね しね* 殺す ちんこ チンコ ちんぽ チンポ まんこ マンコ おめこ きちがい キチガイ チョン* 土人 シナ人 レイプ
씨발 시발 씨팔 ㅅㅂ ㅆㅂ 병신 ㅂㅅ 개새끼 새끼* 좆 좇 보지* 자지* 지랄 창녀 느금마 니애미 쪽바리 짱깨 깜둥이
ควย เย็ด หี* สัส* เหี้ย กะหรี่ อีดอก
`;

/** Rude in Vietnamese only with their accents, and harmless without. */
export const EXACT = ['địt', 'đụ', 'lồn', 'cặc', 'đĩ', 'đéo', 'piç', 'piča', 'pedał', 'göt', 'oç', 'amına', 'fut'];

/** Harmless words with a bad one inside, or in a list of some other language. "-shita": any word that ends like that. */
export const FINE = `
scunthorpe mobydick shitake shiitake shiitakes mishit -shita -shito yoshitomo whittler whittlers
hell damn damned damnit goddamn ass asses badass jackass dumbass smartass kickass crap bastard bastards butt butts bum
booty bloody bugger bollocks sexy suck sucks sucker hardcore domination escort snatch tushy eunuch xxx
balls beaver fanny knob kinky swinger topless voyeur undressing juggs barely playboy bondage bunny shag
bite bitte randi lund anita regina mona peter johny pina monta con concha naida amador del bonner rosette vadia pippa mose
franc reva olla fan pico hard pitt pinto bobo infierno comer bimbo woops rappe
got gotten stake gat pele inferno mama pica fava pot bander burro keeling kutas busty pipi pis nicht fodder twinkie loda cona
peder jaap gerbe corno putto strappado shrimping skeet mufti muts
`;
