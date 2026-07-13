/**
 * BookEase — Appointment Booking Logic
 * Uses localStorage for persistence (no backend).
 */

(function () {
  "use strict";

  const STORAGE_KEY = "bookease_bookings";
  const PROFILE_KEY = "bookease_profile";

  const ALL_TIME_SLOTS = [
    "09:00 AM",
    "09:30 AM",
    "10:00 AM",
    "10:30 AM",
    "11:00 AM",
    "11:30 AM",
    "01:00 PM",
    "01:30 PM",
    "02:00 PM",
    "02:30 PM",
    "03:00 PM",
    "03:30 PM",
    "04:00 PM",
    "04:30 PM",
    "05:00 PM",
  ];

  // DOM elements
  const bookingForm = document.getElementById("bookingForm");
  const serviceSelect = document.getElementById("serviceSelect");
  const bookingDate = document.getElementById("bookingDate");
  const timeSlotsContainer = document.getElementById("timeSlots");
  const selectedTimeInput = document.getElementById("selectedTime");
  const slotHint = document.getElementById("slotHint");
  const timeError = document.getElementById("timeError");
  const bookingsList = document.getElementById("bookingsList");
  const emptyBookings = document.getElementById("emptyBookings");
  const bookingsToolbar = document.getElementById("bookingsToolbar");
  const filterStatus = document.getElementById("filterStatus");
  const filterService = document.getElementById("filterService");
  const statTotal = document.getElementById("statTotal");
  const statUpcoming = document.getElementById("statUpcoming");
  const confirmModal = new bootstrap.Modal(
    document.getElementById("confirmModal"),
  );
  const confirmDetails = document.getElementById("confirmDetails");
  const cancelModal = new bootstrap.Modal(
    document.getElementById("cancelModal"),
  );
  const cancelDetails = document.getElementById("cancelDetails");
  const confirmCancelBtn = document.getElementById("confirmCancelBtn");
  const nextAppointmentBar = document.getElementById("nextAppointmentBar");
  const nextApptText = document.getElementById("nextApptText");
  const countdownTimer = document.getElementById("countdownTimer");
  const quickRebookAlert = document.getElementById("quickRebookAlert");
  const quickRebookText = document.getElementById("quickRebookText");
  const dismissRebook = document.getElementById("dismissRebook");
  const toastContainer = document.getElementById("toastContainer");

  const fullNameInput = document.getElementById("fullName");
  const emailInput = document.getElementById("email");
  const phoneInput = document.getElementById("phone");

  let countdownInterval = null;
  let nextBookingDateTime = null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  bookingDate.min = formatDateInput(today);

  // --- localStorage helpers ---

  function getBookings() {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  function saveBookings(bookings) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bookings));
  }

  function getProfile() {
    try {
      const data = localStorage.getItem(PROFILE_KEY);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  }

  function saveProfile(profile) {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  }

  function generateId() {
    return "bk_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
  }

  // --- Date & time utilities ---

  function formatDateInput(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + d;
  }

  function formatDisplayDate(dateStr) {
    const options = {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    };
    return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", options);
  }

  /** Convert booking date + time string into a Date object */
  function parseBookingDateTime(dateStr, timeStr) {
    const parts = timeStr.match(/(\d+):(\d+)\s*(AM|PM)/i);
    if (!parts) return new Date(dateStr + "T00:00:00");

    let hours = parseInt(parts[1], 10);
    const minutes = parseInt(parts[2], 10);
    const period = parts[3].toUpperCase();

    if (period === "PM" && hours !== 12) hours += 12;
    if (period === "AM" && hours === 12) hours = 0;

    const dt = new Date(dateStr + "T00:00:00");
    dt.setHours(hours, minutes, 0, 0);
    return dt;
  }

  function isBookingPast(booking) {
    return parseBookingDateTime(booking.date, booking.time) < new Date();
  }

  function isBookingUpcoming(booking) {
    return !isBookingPast(booking);
  }

  // --- Toast notifications (replaces alert) ---

  function showToast(message, type) {
    type = type || "success";
    const bgClass =
      type === "danger"
        ? "text-bg-danger"
        : type === "warning"
          ? "text-bg-warning"
          : "text-bg-success";
    const icon =
      type === "danger"
        ? "exclamation-circle"
        : type === "warning"
          ? "exclamation-triangle"
          : "check-circle";

    const toastEl = document.createElement("div");
    toastEl.className = "toast align-items-center border-0 " + bgClass;
    toastEl.setAttribute("role", "alert");
    toastEl.innerHTML =
      '<div class="d-flex">' +
      '<div class="toast-body"><i class="bi bi-' +
      icon +
      ' me-2"></i>' +
      escapeHtml(message) +
      "</div>" +
      '<button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>' +
      "</div>";

    toastContainer.appendChild(toastEl);
    const toast = new bootstrap.Toast(toastEl, { delay: 4000 });
    toast.show();
    toastEl.addEventListener("hidden.bs.toast", function () {
      toastEl.remove();
    });
  }

  // --- Duplicate check ---

  function isSlotTaken(service, date, time, excludeId) {
    return getBookings().some(function (b) {
      return (
        b.service === service &&
        b.date === date &&
        b.time === time &&
        b.id !== excludeId
      );
    });
  }

  // --- Time slots ---

  function clearSelectedTime() {
    selectedTimeInput.value = "";
    timeError.classList.add("d-none");
  }

  function renderTimeSlots() {
    const date = bookingDate.value;
    const service = serviceSelect.value;
    timeSlotsContainer.innerHTML = "";
    clearSelectedTime();

    if (!date) {
      slotHint.textContent = "Select a date to see available times.";
      return;
    }
    if (!service) {
      slotHint.textContent = "Select a service to check availability.";
      return;
    }

    const takenCount = ALL_TIME_SLOTS.filter(function (s) {
      return isSlotTaken(service, date, s);
    }).length;

    slotHint.textContent =
      takenCount > 0
        ? takenCount + " slot(s) booked. Pick an available time below."
        : "All slots available — click to select.";

    ALL_TIME_SLOTS.forEach(function (slot) {
      const taken = isSlotTaken(service, date, slot);
      const col = document.createElement("div");
      col.className = "col-6 col-sm-auto";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-outline-primary time-slot w-100";
      if (taken) btn.classList.add("disabled");
      btn.textContent = slot;
      btn.dataset.time = slot;

      if (!taken) {
        btn.addEventListener("click", function () {
          document.querySelectorAll(".time-slot").forEach(function (el) {
            el.classList.remove("active");
          });
          btn.classList.add("active");
          selectedTimeInput.value = slot;
          timeError.classList.add("d-none");
        });
      }

      col.appendChild(btn);
      timeSlotsContainer.appendChild(col);
    });
  }

  // --- Service card selection ---

  function selectService(service) {
    serviceSelect.value = service;
    document.querySelectorAll(".service-card").forEach(function (card) {
      card.classList.toggle("active", card.dataset.service === service);
    });
    renderTimeSlots();
  }

  document.querySelectorAll(".service-card").forEach(function (card) {
    card.addEventListener("click", function () {
      selectService(card.dataset.service);
      document.getElementById("booking").scrollIntoView({ behavior: "smooth" });
    });
  });

  serviceSelect.addEventListener("change", function () {
    selectService(serviceSelect.value);
  });

  bookingDate.addEventListener("change", renderTimeSlots);

  // --- Auto-fill saved user profile ---

  function loadSavedProfile() {
    const profile = getProfile();
    if (!profile) return;

    if (!fullNameInput.value) fullNameInput.value = profile.name || "";
    if (!emailInput.value) emailInput.value = profile.email || "";
    if (!phoneInput.value) phoneInput.value = profile.phone || "";
  }

  // --- Quick Rebook: pre-fill form from existing booking ---

  function quickRebook(booking) {
    fullNameInput.value = booking.name;
    emailInput.value = booking.email;
    phoneInput.value = booking.phone;
    selectService(booking.service);

    quickRebookText.textContent =
      'Rebooking "' + booking.service + '" — pick a new date and time.';
    quickRebookAlert.classList.remove("d-none");

    document.getElementById("booking").scrollIntoView({ behavior: "smooth" });
    showToast("Form filled — choose a new date and time.", "success");
  }

  dismissRebook.addEventListener("click", function () {
    quickRebookAlert.classList.add("d-none");
  });

  // --- Form submission ---

  bookingForm.addEventListener("submit", function (e) {
    e.preventDefault();

    let isValid = true;

    [fullNameInput, emailInput, phoneInput, serviceSelect, bookingDate].forEach(
      function (field) {
        if (!field.checkValidity()) {
          field.classList.add("is-invalid");
          isValid = false;
        } else {
          field.classList.remove("is-invalid");
        }
      },
    );

    if (!selectedTimeInput.value) {
      timeError.classList.remove("d-none");
      isValid = false;
    } else {
      timeError.classList.add("d-none");
    }

    if (!isValid) {
      showToast("Please fill in all required fields.", "warning");
      return;
    }

    const booking = {
      id: generateId(),
      name: fullNameInput.value.trim(),
      email: emailInput.value.trim(),
      phone: phoneInput.value.trim(),
      service: serviceSelect.value,
      date: bookingDate.value,
      time: selectedTimeInput.value,
      notes: document.getElementById("notes").value.trim(),
      createdAt: new Date().toISOString(),
    };

    if (isSlotTaken(booking.service, booking.date, booking.time)) {
      showToast(
        "This slot is already booked. Please choose another time.",
        "danger",
      );
      renderTimeSlots();
      return;
    }

    const bookings = getBookings();
    bookings.unshift(booking);
    saveBookings(bookings);

    // Remember user info for next visit
    saveProfile({
      name: booking.name,
      email: booking.email,
      phone: booking.phone,
    });

    confirmDetails.textContent =
      booking.service +
      " on " +
      formatDisplayDate(booking.date) +
      " at " +
      booking.time +
      ". A confirmation has been saved to your bookings.";
    confirmModal.show();

    bookingForm.reset();
    document.querySelectorAll(".service-card").forEach(function (c) {
      c.classList.remove("active");
    });
    quickRebookAlert.classList.add("d-none");
    timeSlotsContainer.innerHTML = "";
    slotHint.textContent = "Select a date to see available times.";
    clearSelectedTime();
    bookingDate.min = formatDateInput(today);

    // Restore profile after reset
    loadSavedProfile();

    renderBookings();
    updateCountdownBar();
    showToast("Appointment booked successfully!", "success");
  });

  bookingForm.querySelectorAll("input, select").forEach(function (field) {
    field.addEventListener("input", function () {
      field.classList.remove("is-invalid");
    });
    field.addEventListener("change", function () {
      field.classList.remove("is-invalid");
    });
  });

  // --- Live countdown to next appointment ---

  function getNextUpcomingBooking() {
    const upcoming = getBookings()
      .filter(isBookingUpcoming)
      .map(function (b) {
        return { booking: b, datetime: parseBookingDateTime(b.date, b.time) };
      })
      .sort(function (a, b) {
        return a.datetime - b.datetime;
      });

    return upcoming.length ? upcoming[0] : null;
  }

  function formatCountdown(ms) {
    if (ms <= 0) return "Starting now!";

    const totalSec = Math.floor(ms / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;

    if (days > 0) return days + "d " + hours + "h " + mins + "m";
    if (hours > 0) return hours + "h " + mins + "m " + secs + "s";
    return mins + "m " + secs + "s";
  }

  function updateCountdownBar() {
    const next = getNextUpcomingBooking();

    if (!next) {
      nextAppointmentBar.classList.add("d-none");
      nextBookingDateTime = null;
      if (countdownInterval) {
        clearInterval(countdownInterval);
        countdownInterval = null;
      }
      return;
    }

    const b = next.booking;
    nextBookingDateTime = next.datetime;
    nextApptText.textContent =
      b.service + " · " + formatDisplayDate(b.date) + " at " + b.time;
    nextAppointmentBar.classList.remove("d-none");

    function tick() {
      const remaining = nextBookingDateTime - new Date();
      countdownTimer.textContent = formatCountdown(remaining);
      countdownTimer.classList.remove("bg-success", "bg-primary");
      countdownTimer.classList.add(
        remaining <= 0 ? "bg-success" : "bg-primary",
      );
    }

    tick();
    if (!countdownInterval) {
      countdownInterval = setInterval(tick, 1000);
    }
  }

  // --- My Bookings: filter, stats, render ---

  function getServiceIcon(service) {
    const icons = {
      "General Consultation": "heart-pulse",
      "Hair Styling": "scissors",
      "Private Lesson": "book",
      "Wellness Session": "flower1",
    };
    return icons[service] || "calendar-check";
  }

  function getFilteredBookings() {
    const status = filterStatus.value;
    const service = filterService.value;

    return getBookings().filter(function (b) {
      if (status === "upcoming" && !isBookingUpcoming(b)) return false;
      if (status === "past" && !isBookingPast(b)) return false;
      if (service !== "all" && b.service !== service) return false;
      return true;
    });
  }

  function updateBookingStats() {
    const all = getBookings();
    statTotal.textContent = all.length;
    statUpcoming.textContent = all.filter(isBookingUpcoming).length;
  }

  let pendingDeleteId = null;

  function openCancelModal(booking) {
    pendingDeleteId = booking.id;
    cancelDetails.innerHTML =
      '<div class="mb-2"><i class="bi bi-briefcase text-primary me-2"></i><strong>' +
      escapeHtml(booking.service) +
      "</strong></div>" +
      '<div class="mb-2"><i class="bi bi-calendar3 text-primary me-2"></i>' +
      formatDisplayDate(booking.date) +
      "</div>" +
      '<div class="mb-2"><i class="bi bi-clock text-primary me-2"></i>' +
      escapeHtml(booking.time) +
      "</div>" +
      '<div><i class="bi bi-person text-primary me-2"></i>' +
      escapeHtml(booking.name) +
      "</div>";
    cancelModal.show();
  }

  function deleteBooking(id) {
    saveBookings(
      getBookings().filter(function (b) {
        return b.id !== id;
      }),
    );

    renderBookings();
    renderTimeSlots();
    updateCountdownBar();
    showToast("Booking cancelled.", "warning");
  }

  confirmCancelBtn.addEventListener("click", function () {
    if (!pendingDeleteId) return;
    deleteBooking(pendingDeleteId);
    pendingDeleteId = null;
    cancelModal.hide();
  });

  document
    .getElementById("cancelModal")
    .addEventListener("hidden.bs.modal", function () {
      pendingDeleteId = null;
    });

  function renderBookings() {
    const all = getBookings();
    const filtered = getFilteredBookings();

    bookingsList.innerHTML = "";
    updateBookingStats();

    if (all.length === 0) {
      bookingsToolbar.classList.add("d-none");
      emptyBookings.classList.remove("d-none");
      return;
    }

    bookingsToolbar.classList.remove("d-none");
    emptyBookings.classList.add("d-none");

    if (filtered.length === 0) {
      bookingsList.innerHTML =
        '<div class="col-12 text-center py-4 text-muted">' +
        '<i class="bi bi-funnel display-6"></i>' +
        '<p class="mt-2 mb-0">No bookings match your filter.</p>' +
        "</div>";
      return;
    }

    filtered.forEach(function (b) {
      const past = isBookingPast(b);
      const col = document.createElement("div");
      col.className = "col-12 col-sm-6 col-md-6 col-lg-4";

      const statusBadge = past
        ? '<span class="badge bg-secondary status-badge">Past</span>'
        : '<span class="badge bg-success status-badge">Upcoming</span>';

      col.innerHTML =
        '<div class="card booking-item border-0 h-100 p-3 p-md-4' +
        (past ? " past-booking" : "") +
        '">' +
        '<div class="d-flex align-items-start justify-content-between mb-2">' +
        '<div class="service-icon flex-shrink-0" style="width:48px;height:48px;font-size:1.1rem;">' +
        '<i class="bi bi-' +
        getServiceIcon(b.service) +
        '"></i>' +
        "</div>" +
        '<div class="d-flex gap-1">' +
        statusBadge +
        '<button type="button" class="btn btn-outline-danger btn-sm delete-btn" title="Cancel">' +
        '<i class="bi bi-trash"></i>' +
        "</button>" +
        "</div>" +
        "</div>" +
        '<h5 class="fw-semibold mb-1">' +
        escapeHtml(b.service) +
        "</h5>" +
        '<p class="text-muted small mb-2"><i class="bi bi-person me-1"></i>' +
        escapeHtml(b.name) +
        "</p>" +
        '<p class="text-muted small mb-1"><i class="bi bi-calendar3 me-1"></i>' +
        formatDisplayDate(b.date) +
        "</p>" +
        '<p class="text-muted small mb-1"><i class="bi bi-clock me-1"></i>' +
        escapeHtml(b.time) +
        "</p>" +
        '<p class="text-muted small mb-3"><i class="bi bi-envelope me-1"></i>' +
        escapeHtml(b.email) +
        "</p>" +
        (b.notes
          ? '<p class="text-muted small mb-3 fst-italic">"' +
            escapeHtml(b.notes) +
            '"</p>'
          : "") +
        '<button type="button" class="btn btn-outline-primary btn-sm w-100 rebook-btn">' +
        '<i class="bi bi-arrow-repeat me-1"></i>Quick Rebook' +
        "</button>" +
        "</div>";

      col.querySelector(".delete-btn").addEventListener("click", function () {
        openCancelModal(b);
      });

      col.querySelector(".rebook-btn").addEventListener("click", function () {
        quickRebook(b);
      });

      bookingsList.appendChild(col);
    });
  }

  filterStatus.addEventListener("change", renderBookings);
  filterService.addEventListener("change", renderBookings);

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  // --- Init ---
  loadSavedProfile();
  renderBookings();
  updateCountdownBar();
})();
