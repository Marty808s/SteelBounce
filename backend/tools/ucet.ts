// Správa účtů přímo na serveru, spouští se přes vps/ucet.sh. Hra ani web tyhle příkazy nenabízí.
import { startAccounts } from "../accounts/index.js";

const [command, name = "", amount = ""] = process.argv.slice(2);
const book = await startAccounts();
if (!book) process.exit(1);
const missing = (): never => {
  console.log(`Účet „${name}“ neexistuje.`);
  process.exit(1);
};
if (command === "pocet") console.log(`Účtů: ${book.count()}`);
else if (command === "chrom" && name && /^-?\d{1,7}$/.test(amount)) console.log(`${name} má teď ${book.addGold(name, Number(amount)) ?? missing()} chromu.`);
else if (command === "kod" && name) console.log(`Nový záchranný kód pro ${name}: ${book.freshRecovery(name) ?? missing()}\nDejte ho jen majiteli účtu. Nastaví si jím nové heslo přes Zapomenuté heslo.`);
else if (command === "spravce" && name) {
  if (!book.setAdmin(name, amount !== "ne")) missing();
  console.log(amount === "ne" ? `${name} už není správce.` : `${name} je správce. V hlavní nabídce hry uvidí po obnovení stránky tlačítko Stav serveru.`);
} else if (command === "zaloha") {
  book.upkeep();
  console.log("Dnešní záloha je hotová.");
} else console.log("Použití:\n  ucet.sh pocet                 kolik je účtů\n  ucet.sh chrom JMENO POCET     přidá chrom (záporné číslo ubere)\n  ucet.sh kod JMENO             nový záchranný kód, když hráč ztratil heslo i kód\n  ucet.sh spravce JMENO         účet uvidí ve hře stav serveru (na konci „ne“ to zruší)\n  ucet.sh zaloha                udělá dnešní zálohu, pokud ještě není\nJméno s mezerou dejte do uvozovek.");
