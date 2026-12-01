function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem("blinder:" + key)) ?? fallback; } catch { return fallback; }
}
export const readGuestProfile = () => read("guest-profile",{displayName:"",photo:""});
export const savedPlaces = account => account?.signedIn ? account.places ?? [] : read("guest-places",[]);

async function thumbnail(file) {
  const img = await createImageBitmap(file);
  const c = document.createElement("canvas"); c.width = c.height = 112;
  const side = Math.min(img.width,img.height);
  c.getContext("2d").drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,112,112);
  img.close(); return c.toDataURL("image/jpeg",.76);
}
export function profilePanel(ui) {
  const {account,element,button,openSheet,accountAction,accountStatus,onProfile,onPlaces,signInLink} = ui;
  const p = account?.signedIn ? account : readGuestProfile();
  const content = [];
  if (account?.signedIn && !account.handle) {
    content.push(element("p","Choose your permanent @username. Friends use it to find you. You can change your display name and photo later."));
    const handle = element("input"); handle.placeholder = "@username"; handle.setAttribute("aria-label","Permanent username");
    content.push(handle,button("Save permanent username", async () => {if(await accountAction({type:"profile",handle:handle.value})) onProfile();}));
  } else {
    let photo = p.photo || "";
    const image = element("img"); image.className="profile-photo"; image.alt="Your profile photo"; image.hidden=!photo;
    if(photo) image.src=photo;
    const field = element("label","Display name"); const name=element("input"); name.maxLength=24; name.value=p.displayName || p.handle || ""; field.append(name);
    const upload=element("label","Change photo"); const file=element("input"); file.type="file"; file.accept="image/*"; upload.append(file);
    const save=button("Save profile",async () => {
      const displayName=name.value.trim(); if(!displayName) return accountStatus("Enter a display name.");
      if(account?.signedIn) { if(!await accountAction({type:"appearance",photo,displayName})) return; }
      else localStorage.setItem("blinder:guest-profile",JSON.stringify({photo,displayName}));
      onProfile(); accountStatus("Profile saved.");
    });
    file.onchange=async () => { if(!file.files[0]) return; save.disabled=true;
      try {photo=await thumbnail(file.files[0]);image.src=photo;image.hidden=false;} catch {accountStatus("Choose another image.");} finally {save.disabled=false;}
    };
    content.push(element("p",p.handle ? "@"+p.handle+" · permanent username" : "Guest profile · saved on this device"),image,field,upload,save);
  }
  content.push(button("My places",onPlaces,"secondary"));
  if(account?.signedIn) {
    const signout=element("a","Sign out","text-button");signout.href="/signout-with-chatgpt?return_to=%2F";signout.target="_top";content.push(signout);
  } else content.push(signInLink("profile"));
  const del=button("Delete account · coming later",()=>{},"text-button");del.disabled=true;content.push(del);
  openSheet("My profile",content,"profile");
}
export function placesPanel(ui) {
  const {element,button,openSheet,account,accountAction,accountStatus,onPlaces}=ui;
  const places=savedPlaces(account);
  const content=[element("p",account?.signedIn ? "Choose saved places when creating an outing." : "Saved on this device. Choose places when creating an outing.")];
  for(const p of places) {
    const row=element("div");row.append(element("strong",p.name),element("p",p.address),button("Remove",async()=>{
      if(account?.signedIn){if(!await accountAction({type:"remove-place",id:p.id}))return;}
      else localStorage.setItem("blinder:guest-places",JSON.stringify(places.filter(x=>x.id!==p.id)));
      onPlaces();
    },"text-button"));content.push(row);
  }
  const form=element("form",undefined,"entry-form");
  for(const [key,title,max] of [["name","Place name",80],["address","Street address and city",160]]) {
    const label=element("label",title),input=element("input");input.name=key;input.maxLength=max;input.required=true;label.append(input);form.append(label);
  }
  const save=element("button","Save place","primary");form.append(save);form.onsubmit=async e=>{
    e.preventDefault();const p={id:crypto.randomUUID(),name:form.elements.namedItem("name").value.trim(),address:form.elements.address.value.trim()};
    if(!p.name || !p.address)return accountStatus("Enter a name and address."); save.disabled=true;
    try {if(account?.signedIn){if(!await accountAction({type:"save-place",place:p}))return;}
      else localStorage.setItem("blinder:guest-places",JSON.stringify([...places,p]));
      onPlaces();
    } finally {save.disabled=false;}
  };
  openSheet("My places",[...content,form],"places");
}
