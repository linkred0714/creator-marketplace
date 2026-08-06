let state = {
  users: [],
  currentUserId: null,
  activeProfileId: null,
  chats: {}
};

function getCurrentUser() {
  return state.users.find((user) => user.id === state.currentUserId) || null;
}

function getUserById(userId) {
  return state.users.find((user) => user.id === Number(userId)) || null;
}

async function loadCreators() {
  const response = await fetch('/api/creators');
  const data = await response.json();
  state.users = data.users || [];
  if (!state.activeProfileId && state.users.length) {
    state.activeProfileId = state.users[0].id;
  }
  render();
}

async function loadChats() {
  const currentUser = getCurrentUser();
  if (!currentUser || !state.activeProfileId) return;
  const response = await fetch(`/api/chats?userId=${currentUser.id}&profileId=${state.activeProfileId}`);
  const data = await response.json();
  state.chats[`${Math.min(currentUser.id, state.activeProfileId)}-${Math.max(currentUser.id, state.activeProfileId)}`] = data.messages || [];
}

function formatPrice(value) {
  return `$${Number(value).toFixed(2)}`;
}

function renderCreators() {
  const creatorGrid = document.getElementById('creatorGrid');
  creatorGrid.innerHTML = '';

  state.users.forEach((user) => {
    const card = document.createElement('article');
    card.className = 'card creator-card';
    const primaryListing = user.listings[0];
    card.innerHTML = `
      ${user.avatar ? `<img class="creator-avatar" src="${user.avatar}" alt="${user.name}">` : '<div class="creator-avatar" style="background: linear-gradient(135deg, #ff6b6b, #55d6be);"></div>'}
      <h3>${user.name}</h3>
      <p class="meta">${user.specialty}${user.location ? ` • ${user.location}` : ''}</p>
      <p>${user.bio}</p>
      ${primaryListing ? `<p><strong>Featured:</strong> ${primaryListing.title} • ${formatPrice(primaryListing.price)}</p>` : '<p>No listings yet.</p>'}
      <button class="btn secondary view-profile" data-user-id="${user.id}">View page</button>
    `;
    creatorGrid.appendChild(card);
  });
}

function renderDashboard() {
  const section = document.querySelector('[data-section="dashboard"]');
  const logoutBtn = document.getElementById('logoutBtn');
  const currentUser = getCurrentUser();

  if (currentUser) {
    section.classList.remove('hidden');
    logoutBtn.classList.remove('hidden');
  } else {
    section.classList.add('hidden');
    logoutBtn.classList.add('hidden');
  }

  const preview = document.getElementById('profilePreview');
  if (!currentUser) {
    preview.innerHTML = '<p>Create an account to see your public page preview.</p>';
    return;
  }

  preview.innerHTML = `
    <h3>${currentUser.name}</h3>
    ${currentUser.avatar ? `<img class="creator-avatar" src="${currentUser.avatar}" alt="${currentUser.name}">` : ''}
    <p>${currentUser.bio}</p>
    <p class="meta">${currentUser.specialty}${currentUser.location ? ` • ${currentUser.location}` : ''}</p>
    <div class="listing-item">
      ${currentUser.listings.length > 0 ? currentUser.listings.map((listing) => `
        <div class="listing-item">
          <strong>${listing.title}</strong>
          <p>${formatPrice(listing.price)}</p>
          <p>${listing.description}</p>
        </div>
      `).join('') : '<p>No listings yet. Add one above.</p>'}
    </div>
  `;
}

async function renderModal() {
  const modal = document.getElementById('profileModal');
  const content = document.getElementById('profileContent');
  const profile = getUserById(state.activeProfileId);

  if (!profile) {
    modal.classList.add('hidden');
    return;
  }

  const currentUser = getCurrentUser();
  const conversationKey = `${Math.min(profile.id, currentUser?.id || 0)}-${Math.max(profile.id, currentUser?.id || 0)}`;
  if (currentUser && currentUser.id !== profile.id) {
    await loadChats();
  }
  const conversation = state.chats[conversationKey] || [];

  content.innerHTML = `
    <div class="profile-header">
      ${profile.avatar ? `<img class="creator-avatar" src="${profile.avatar}" alt="${profile.name}">` : ''}
      <h2>${profile.name}</h2>
      <p>${profile.bio}</p>
      <p class="meta">${profile.specialty}${profile.location ? ` • ${profile.location}` : ''}</p>
      <div class="profile-actions">
        <button class="btn primary buy-now" data-listing-title="${profile.listings[0] ? profile.listings[0].title : 'your listing'}">Buy now</button>
        <button class="btn secondary partnership-request">Request partnership</button>
      </div>
    </div>
    <div class="grid">
      ${profile.listings.length > 0 ? profile.listings.map((listing) => `
        <article class="card">
          <h3>${listing.title}</h3>
          ${listing.imageUrl ? `<img class="listing-image" src="${listing.imageUrl}" alt="${listing.title}">` : ''}
          <p>${listing.description}</p>
          <p><strong>${formatPrice(listing.price)}</strong></p>
          ${listing.videoUrl ? `<video controls src="${listing.videoUrl}"></video>` : ''}
          <button class="btn primary buy-now" data-listing-title="${listing.title}">Buy now</button>
        </article>
      `).join('') : '<p>This creator has not posted any listings yet.</p>'}
    </div>
    <div class="chat-window card">
      <h3>Chat with ${profile.name}</h3>
      <div class="chat-messages">
        ${conversation.length > 0 ? conversation.map((message) => `<div class="chat-bubble">${message.text}</div>`).join('') : '<p class="small">Start a conversation to build a business partnership.</p>'}
      </div>
      <form id="chatForm" class="form-card">
        <input id="chatInput" type="text" placeholder="Type a message..." required>
        <button type="submit" class="btn secondary">Send message</button>
      </form>
      <p id="purchaseMessage" class="message"></p>
    </div>
  `;

  modal.classList.remove('hidden');
  attachModalEvents();
}

async function attachModalEvents() {
  document.querySelectorAll('.buy-now').forEach((button) => {
    button.addEventListener('click', async () => {
      const title = button.getAttribute('data-listing-title');
      const message = document.getElementById('purchaseMessage');
      const currentUser = getCurrentUser();
      if (!currentUser) {
        message.textContent = 'Log in before requesting a purchase.';
        return;
      }

      const response = await fetch('/api/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUser.id, listingTitle: title, message: `Purchase request for ${title}` })
      });

      if (response.ok) {
        message.textContent = `Purchase request sent for ${title}. The creator can reply in chat.`;
      } else {
        message.textContent = 'Purchase request failed.';
      }
    });
  });

  const partnershipButton = document.querySelector('.partnership-request');
  if (partnershipButton) {
    partnershipButton.addEventListener('click', async () => {
      const currentUser = getCurrentUser();
      const profile = getUserById(state.activeProfileId);
      const message = document.getElementById('purchaseMessage');
      if (!currentUser || !profile) {
        message.textContent = 'Log in to request a partnership with this creator.';
        return;
      }

      const response = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUser.id, profileId: profile.id, text: `${currentUser.name}: I would love to explore a business partnership with you.` })
      });

      if (response.ok) {
        await loadChats();
        renderModal();
        message.textContent = 'Partnership request sent.';
      } else {
        message.textContent = 'Partnership request failed.';
      }
    });
  }

  const chatForm = document.getElementById('chatForm');
  if (!chatForm) return;

  chatForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = document.getElementById('chatInput');
    const profile = getUserById(state.activeProfileId);
    const currentUser = getCurrentUser();
    if (!profile || !currentUser) {
      return;
    }

    const response = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUser.id, profileId: profile.id, text: `${currentUser.name}: ${input.value.trim()}` })
    });

    if (response.ok) {
      await loadChats();
      renderModal();
      input.value = '';
    }
  });
}

function render() {
  renderCreators();
  renderDashboard();
  renderModal();
}

function openProfile(userId) {
  state.activeProfileId = Number(userId);
  renderModal();
}

function handleAuth() {
  const signupForm = document.getElementById('signupForm');
  const loginForm = document.getElementById('loginForm');
  const authMessage = document.getElementById('authMessage');

  signupForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = document.getElementById('signupName').value.trim();
    const email = document.getElementById('signupEmail').value.trim();
    const password = document.getElementById('signupPassword').value.trim();
    const bio = document.getElementById('signupBio').value.trim();
    const location = document.getElementById('signupLocation').value.trim();
    const avatarInput = document.getElementById('signupAvatar');

    if (!name || !email || !password || !bio) {
      authMessage.textContent = 'Please fill in all fields before creating an account.';
      return;
    }

    let avatar = '';
    if (avatarInput.files && avatarInput.files[0]) {
      avatar = await fileToDataUrl(avatarInput.files[0]);
    }

    const response = await fetch('/api/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, bio, location, avatar })
    });

    const result = await response.json();
    if (!response.ok) {
      authMessage.textContent = result.error || 'Signup failed.';
      return;
    }

    state.currentUserId = result.user.id;
    state.activeProfileId = result.user.id;
    signupForm.reset();
    authMessage.textContent = 'Account created! Your creator page is ready.';
    await loadCreators();
    render();
  });

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value.trim();

    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    const result = await response.json();
    if (!response.ok) {
      authMessage.textContent = result.error || 'Login failed.';
      return;
    }

    state.currentUserId = result.user.id;
    state.activeProfileId = result.user.id;
    loginForm.reset();
    authMessage.textContent = `Welcome back, ${result.user.name}!`;
    await loadCreators();
    render();
  });
}

function handleListings() {
  const listingForm = document.getElementById('listingForm');
  const listingMessage = document.getElementById('listingMessage');

  listingForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const currentUser = getCurrentUser();
    if (!currentUser) {
      listingMessage.textContent = 'Please log in before posting a listing.';
      return;
    }

    const title = document.getElementById('listingTitle').value.trim();
    const price = document.getElementById('listingPrice').value.trim();
    const description = document.getElementById('listingDescription').value.trim();
    const videoInput = document.getElementById('listingVideo');
    const imageInput = document.getElementById('listingImage');
    let videoUrl = '';
    let imageUrl = '';

    if (videoInput.files && videoInput.files[0]) {
      videoUrl = await fileToDataUrl(videoInput.files[0]);
    }

    if (imageInput.files && imageInput.files[0]) {
      imageUrl = await fileToDataUrl(imageInput.files[0]);
    }

    const response = await fetch('/api/listings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUser.id, title, price, description, videoUrl, imageUrl })
    });

    if (!response.ok) {
      listingMessage.textContent = 'Unable to save your listing right now.';
      return;
    }

    listingForm.reset();
    listingMessage.textContent = 'Your listing is now live on your page.';
    await loadCreators();
    render();
  });
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function handleProfileNavigation() {
  document.getElementById('creatorGrid').addEventListener('click', (event) => {
    const button = event.target.closest('.view-profile');
    if (!button) return;
    openProfile(button.getAttribute('data-user-id'));
  });

  document.getElementById('closeModal').addEventListener('click', () => {
    document.getElementById('profileModal').classList.add('hidden');
  });

  document.getElementById('logoutBtn').addEventListener('click', () => {
    state.currentUserId = null;
    render();
  });
}

handleAuth();
handleListings();
handleProfileNavigation();
loadCreators();
