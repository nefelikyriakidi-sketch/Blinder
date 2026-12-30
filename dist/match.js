import { venues } from "./venues.js";
import { tikTokPost } from "./round.js";

// Accounts and actions linked by the venues in venues.js. Le Vrai Paris uses
// https://linktr.ee/levraiparismontmartre . Brand pages aren't branch-specific.
const directory = {
  30: { instagram:"lemoulindelagaletteofficiel", phone:"+33146068477", booking:"https://moulindelagaletteparis.com/reservations/" },
  31: { instagram:"lecoq_fils", phone:"+33142598289", booking:"https://lecoq-fils.com/reservations/" },
  32: { instagram:"lamascottemontmartre", phone:"+33146062815", booking:"https://bookings.zenchef.com/results?rid=389156" },
  33: { instagram:"lacouvee.montmartre", phone:"+33142230622", booking:"https://lacouveemontmartre.com/#reservation" },
  34: { instagram:"breizhcafe_fr", brand:true, menu:"https://www.breizhcafe.com/menus", booking:"https://bookings.zenchef.com/results?pid=1001&rid=354760" },
  35: { instagram:"marlette_marlette_", brand:true },
  36: { instagram:"simple.coffeeparis" },
  37: { instagram:"cafe.des.deux.moulins", booking:"https://app.noshow.io/booking/widget/public/gKr9CN215cAs4XPw2Dab8rfch/page",
    menu:"https://www.cafedesdeuxmoulins.com/carte" },
  38: { instagram:"levraiparisbistrot", phone:"+33974641030", booking:"https://widget.thefork.com/fr/f6dd0b62-5a20-4191-9844-4030edbf6783?step=date" },
  39: { instagram:"estrella_athens", phone:"+302103218000", menu:"https://estrella.gr/en/menu/" },
  40: { instagram:"atheneeathens", phone:"+302103251430" },
  41: { instagram:"ateno.athens", phone:"+302103223223", menu:"https://app.served-app.com/website/ateno-athens?lang=en",
    booking:"https://www.i-host.gr/reservations/new?restaurant=1532&channel=website" },
  42: { instagram:"wagamama_gr", brand:true, phone:"+302103311111", menu:"https://www.wagamama.com.gr/en/our-menu" },
};

// Public visitor posts linked by the guides for these exact addresses.
// https://tabi.place/place/mkTNTts9h6aKg6bn6UO2
// https://tabi.place/place/LeWcZi59bM2EW2dVQAMu
// https://tabi.place/place/euNe0s8h0mKgkpWDYIHK
const visitorPosts = {
  30: ["@shaeashleyyy/photo/7686198010065194248","@sophieannenadeau/photo/7325763742464068897"],
  37: ["@patryk_ziomek/video/7676770208404557089"],
  38: ["@ella.sharkey91/video/7254181440684920091"],
};

function domain(url) {
  try { return new URL(url).hostname.replace(/^www\./,""); } catch { return ""; }
}

const digits = phone => (phone ?? "").replace(/\D/g,"");
export function research(place, area) {
  let id = place.id;
  const site = domain(place.website);
  // Don't infer accounts from similar names or import another branch's bookings.
  if (place.credits) {
    id = venues.find(v => directory[v.id]?.phone && digits(directory[v.id].phone) === digits(place.phone)
      && (!site || site === domain(v.website)))?.id;
  }
  const known = directory[id];
  const official = known || (site && Object.keys(directory).map(Number)
    .filter(n => site === domain(venues[n].website)).map(n => directory[n])[0]);
  const handle = site === "instagram.com" ? instagramHandle(place.website) : null;
  const city = known ? id < 39 ? "Paris" : "Athens" : area?.label;
  const search = [place.name, city && !city.startsWith("Map pin") && city !== "Near me" ? city : ""].join(" ").trim();
  return {
    ...place, menu:known?.menu || venues[id]?.menu || place.menu,
    website:id === 38 ? "https://linktr.ee/levraiparismontmartre" : place.website,
    phone:place.phone || known?.phone, booking:known?.booking || place.booking,
    instagram:official?.instagram || handle, brand:official?.brand || (!known && !!official),
    search, posts:(visitorPosts[id] || []).map(path => tikTokPost("https://www.tiktok.com/" + path)),
  };
}

export function instagramHandle(value) {
  const name = value.trim().match(/^(?:https?:\/\/(?:www\.)?instagram\.com\/|@)?([a-z0-9_][a-z0-9._]{0,29})\/?(?:[?#].*)?$/i)?.[1];
  if (!name || /^(p|reels?|stories|explore|accounts|direct|share|tv)$/i.test(name)) return null;
  return name;
}

function link(label, url, style = "") {
  const a = document.createElement("a");
  a.href = url;
  a.textContent = label;
  a.className = style;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}

function frame(src, title) {
  const player = document.createElement("iframe");
  player.src = src;
  player.title = title;
  player.allowFullscreen = true;
  player.loading = "lazy";
  player.referrerPolicy = "no-referrer";
  return player;
}

// Keep third-party requests out of swiping and load embeds only on demand.
function preview(parent, text, build, ui) {
  const {element,button} = ui;
  const box = element("div", undefined, "preview-body");
  const toggle = button(text, () => {
    const opening = box.hidden;
    box.hidden = !opening;
    box.replaceChildren();
    if (opening) build(box);
    toggle.textContent = opening ? "Hide preview" : text;
    toggle.setAttribute("aria-expanded", String(opening));
  }, "preview-toggle");
  box.hidden = true;
  toggle.setAttribute("aria-expanded","false");
  parent.append(toggle, box);
}

function socialSection(name, subtitle, icon, ui) {
  const block = ui.element("section", undefined, "social-section");
  const head = ui.element("div", undefined, "source-head");
  const mark = ui.element("span", icon === "ig" ? "" : "♪", "source-icon " + icon);
  mark.setAttribute("aria-hidden","true");
  const copy = ui.element("div");
  copy.append(ui.element("h3",name),ui.element("small",subtitle));
  head.append(mark,copy);
  block.append(head);
  return block;
}

function instagram(p, ui) {
  const block = socialSection("Instagram",p.manual ? "Your preview" : p.brand ? "From the brand" : "From the restaurant","ig",ui);
  if (!p.instagram) {
    block.querySelector("small").textContent = "Find the venue’s account";
    block.append(link("Search for Instagram ↗","https://www.google.com/search?q=" + encodeURIComponent("site:instagram.com " + p.search),"source-link"));
    const drawer = ui.element("details",undefined,"add-clip");
    const form = ui.element("form");
    const input = ui.element("input");
    input.placeholder = "@username or Instagram profile link";
    input.setAttribute("aria-label",input.placeholder);
    input.required = true;
    input.oninput = () => input.setCustomValidity("");
    form.append(input,ui.element("button","Preview on this device","secondary"));
    form.onsubmit = event => {
      event.preventDefault();
      const handle = instagramHandle(input.value);
      if (!handle) {
        input.setCustomValidity("Use a profile link or username.");
        input.reportValidity();
        return;
      }
      const selected = instagram({...p,instagram:handle,manual:true},ui);
      block.replaceWith(selected);
      selected.querySelector(".preview-toggle").click();
      selected.append(ui.button("Change profile",()=>selected.replaceWith(block),"text-button"));
    };
    drawer.append(ui.element("summary","Preview a profile"),form);
    block.append(drawer);
    return block;
  }
  const profile = "https://www.instagram.com/" + p.instagram + "/";
  block.append(link("@"+p.instagram+" ↗",profile,"source-link"));
  preview(block,"Preview posts",box => {
    box.append(frame(profile+"embed/", "Instagram posts from @"+p.instagram),
      link("No posts showing? Open Instagram ↗",profile,"source-link"));
  },ui);
  return block;
}

function tiktok(p, view, ui) {
  const {element,button,act} = ui;
  const block = socialSection("TikTok","From visitors and creators","tt",ui);
  const own = view.clips || [];
  const posts = [...own, ...p.posts.filter(pick => !own.some(item => item.id === pick.id))].slice(0,3);
  block.append(link("Search TikTok ↗", "https://www.tiktok.com/search?q=" + encodeURIComponent(p.search + " food review"),"source-link"));
  if (posts.length) {
    preview(block, posts.length === 1 ? "Preview 1 post" : "Preview "+posts.length+" posts", box => {
      const row = element("div",undefined,"clip-row");
      for (const post of posts) {
        const item = element("div",undefined,"clip");
        if (post.id) item.append(frame("https://www.tiktok.com/player/v1/"+post.id+"?autoplay=0&loop=0", "TikTok by " + (post.handle || "a visitor")));
        item.append(link(post.handle ? "@"+post.handle+" ↗" : "Open TikTok ↗",post.url,"source-link"));
        if (own.includes(post)) {
          item.append(element("small","Added by the group"));
          if (post.mine || view.host) item.append(button("Remove", () => act({type:"remove-clip",place:view.proposal,url:post.url}),"text-button"));
        }
        row.append(item);
      }
      box.append(row);
    },ui);
  }
  if (own.length < 3) {
    const drawer = element("details",undefined,"add-clip");
    drawer.append(element("summary","+ Add a TikTok"));
    const form = element("form");
    const input = element("input");
    input.type = "url";
    input.placeholder = "Paste a TikTok link";
    input.setAttribute("aria-label",input.placeholder);
    input.required = true;
    input.maxLength = 2000;
    const submit = element("button", view.code === "demo" ? "Add to this demo" : "Share with this room","secondary");
    const status = element("small");
    status.setAttribute("role","status");
    form.append(element("small","Choose a visitor’s post about this place."),input,submit,status);
    form.onsubmit = async event => {
      event.preventDefault();
      const clip = tikTokPost(input.value);
      if (!clip) { status.textContent = "Use a public TikTok video or photo link."; return; }
      if (posts.some(post => post.url === clip.url || (clip.id && clip.id === post.id))) {
        status.textContent = "This post is already here."; return;
      }
      submit.disabled = true;
      if (!await act({type:"add-clip",place:view.proposal,url:clip.url})) submit.disabled = false;
    };
    drawer.append(form);
    block.append(drawer);
  }
  return block;
}

export function matchScreen(place, view, ui) {
  const {element,button,photoOf,details} = ui;
  const p = research(place, view.geometry);
  const section = element("section",undefined,"match");
  const heading = element("h1","It’s a match!");
  heading.prepend(element("span","♥"));
  const card = element("article",undefined,"card match-card");
  card.append(photoOf(p,"card-photo"));
  const info = element("div",undefined,"match-info");
  info.append(element("h2",p.name));
  const stats = element("div",undefined,"match-facts");
  if (p.rating) stats.append(element("strong","★ "+p.rating+(p.ratingCount ? " ("+p.ratingCount.toLocaleString()+")":"")));
  if (typeof p.open === "boolean") stats.append(element("strong",p.open ? "Open now" : "Closed now",p.open?"open-now":"closed-now"));
  if (p.price) stats.append(element("span",p.price));
  if (stats.childElementCount) info.append(stats);
  if (p.dish) info.append(element("p",p.dish,"match-dish"));
  if (p.address) info.append(element("p",p.address));
  if (p.hours?.length) {
    const hours = element("details",undefined,"opening-hours");
    hours.append(element("summary","Opening hours"), ...p.hours.map(line => element("p",line)));
    info.append(hours);
  }
  if (!p.credits) info.append(element("small",p.address ? "Illustrative photo" : "Sample venue and photo","photo-note"));
  if (p.directions) info.append(link("Get directions in Google Maps",p.directions,"primary"));
  const actions = element("div",undefined,"match-links");
  if (p.menu) actions.append(link("Menu",p.menu));
  if (p.website) actions.append(link("Website",p.website));
  if (digits(p.phone)) actions.append(link("Call","tel:"+p.phone.replace(/[^+0-9]/g,"")));
  actions.append(button("Details",()=>details(view.proposal),"text-button"));
  info.append(actions);
  if (p.booking) info.append(link("Book a table ↗",p.booking,"secondary"));
  card.append(info);
  section.append(heading,card);
  if (p.address || p.credits) {
    const social = element("div",undefined,"match-social");
    social.append(instagram(p,ui),tiktok(p,view,ui));
    section.append(social);
  }
  return section;
}
