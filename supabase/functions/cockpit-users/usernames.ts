export function normalizeUsername(value:string){return value.trim().normalize('NFC').toLowerCase()}
export function validUsername(value:string){const name=normalizeUsername(value);return /^[a-z0-9äöüß][a-z0-9äöüß._-]{2,39}$/.test(name)&&!name.startsWith('xn--')}
export function loginIdentifier(value:string){
 const name=normalizeUsername(value);
 if(!validUsername(name))throw Error('Nutzername: 3–40 Zeichen, Buchstaben einschließlich ä, ö, ü und ß, Zahlen, Punkt, Bindestrich oder Unterstrich.');
 const local=/[^\x00-\x7f]/.test(name)?'xn--'+Array.from(new TextEncoder().encode(name),b=>b.toString(16).padStart(2,'0')).join(''):name;
 return local+'@users.topsports.invalid';
}
