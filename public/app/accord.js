// Lu avant tout le reste. Une nouvelle version peut s'installer pile pendant l'ouverture : la page vient alors de l'ancienne copie et le code de
// la nouvelle, et rien ne s'affiche. On rouvre une fois : les deux viennent de la même copie. PAGE est écrite par `npm run version`.
const PAGE = "294ae14a";
try { if (document.documentElement.dataset.page !== PAGE && sessionStorage.getItem("accord") !== PAGE) { sessionStorage.setItem("accord", PAGE); location.reload(); } } catch {}
