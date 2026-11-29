import { h } from "../ui/dom.js";
import { pageHead, field, bindForm, avatar } from "../ui/components.js";
import { toast } from "../ui/toast.js";
import { saveProfile, AVATARS } from "../services/user.service.js";
import { validators } from "../utils/validators.js";
import { errorMessage } from "../utils/errors.js";
import { progressSection } from "../ui/progress-view.js";
import { setState } from "../core/store.js";

const COLOR_NAMES = { sage: "أخضر", ocean: "أزرق", sand: "رملي", rose: "وردي", plum: "بنفسجي", ink: "كحلي" };

export function profilePage({ state, onCleanup }) {
  const { user, profile } = state;
  const name = field({ name: "displayName", label: "الاسم", value: profile.displayName, maxlength: 40, validate: validators.name });
  const university = field({ name: "university", label: "الجامعة", value: profile.university, maxlength: 60, validate: validators.maxText(60) });
  const major = field({ name: "major", label: "التخصص", value: profile.major, maxlength: 60, validate: validators.maxText(60) });
  const bio = field({ name: "bio", label: "نبذة قصيرة", control: { tag: "textarea" }, value: profile.bio, maxlength: 160, validate: validators.maxText(160) });
  const colors = h("fieldset", { class: "swatches" }, h("legend", {}, "لون صورتك الرمزية"),
    AVATARS.map((color) => h("label", {},
      h("input", { type: "radio", name: "avatar", value: color, checked: color === profile.avatar, "aria-label": COLOR_NAMES[color] }),
      avatar({ ...profile, avatar: color }))));
  const form = h("form", { class: "card" }, name.el, university.el, major.el, bio.el, colors,
    h("button", { class: "btn btn-primary", type: "submit" }, "حفظ التغييرات"));

  bindForm(form, [name, university, major, bio], async () => {
    const data = {
      displayName: name.input.value.trim(), university: university.input.value.trim(),
      major: major.input.value.trim(), bio: bio.input.value.trim(),
      avatar: form.querySelector('input[name="avatar"]:checked').value,
    };
    await saveProfile(user.uid, data);
    toast("تم حفظ ملفك.");
    setState({ profile: { ...profile, ...data } });
  }, (error) => toast(errorMessage(error), "error"));

  return h("div", {},
    pageHead("ملفي", "اسمك وصورتك وتخصصك ظاهرة للطلاب المسجلين. بريدك يبقى خاصاً."),
    h("div", { class: "profile-head" }, avatar(profile, "avatar-lg"),
      h("div", {}, h("h2", {}, profile.displayName), h("p", { class: "muted", dir: "ltr" }, user.email))),
    h("div", { class: "stack" }, progressSection(user.uid, onCleanup, { details: true }), form));
}
