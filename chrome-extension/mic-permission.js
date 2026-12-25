document.getElementById('btn-request').addEventListener('click', async () => {
  const status = document.getElementById('status');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    status.textContent = 'Microphone enabled! You can close this tab and reopen DrumSense from your Chrome toolbar.';
    status.style.color = '#34d399';
  } catch (err) {
    status.textContent = `Could not enable microphone: ${err && err.message ? err.message : 'Permission denied.'}`;
    status.style.color = '#fb7185';
  }
});
