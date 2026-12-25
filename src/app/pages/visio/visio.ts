import { Component, ElementRef, OnDestroy, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { LocalAudioTrack, LocalTrack, LocalVideoTrack, Participant, RemoteParticipant, RemoteTrack, Room } from 'livekit-client';
import { TPipe } from '../../shared/preferences/traduction';
import { InfosVisio, VisioService } from '../../services/visio/visio-service';
import { NoteInterne, RecrutementService } from '../../services/recrutement/recrutement-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { EconomieDonnees } from '../../shared/preferences/economie';

type Etape = 'chargement' | 'erreur' | 'trop_tot' | 'terminee' | 'preparation' | 'connexion' | 'appel' | 'quittee';
interface Present { identite: string; nom: string; role: 'candidat' | 'recruteur'; video: boolean }
interface MessageChat { de: string; texte: string; heure: Date; moi: boolean }

/**
 * Lot 6.3 : entretien en visio « Sur NimbaJobs » (LiveKit).
 * Test du micro et de la caméra, salle d'attente, vidéo légère et passage
 * automatique en audio seul, chat, notes internes (recruteur), « Passer au
 * téléphone ». Aucun enregistrement.
 */
@Component({
  selector: 'app-visio',
  imports: [TPipe, DatePipe, DecimalPipe, RouterLink],
  templateUrl: './visio.html',
  styleUrl: './visio.css',
})
export class Visio implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private visio = inject(VisioService);
  private recrutement = inject(RecrutementService);

  private readonly apercu = viewChild<ElementRef<HTMLVideoElement>>('apercu');
  private readonly scene = viewChild<ElementRef<HTMLDivElement>>('scene');
  private readonly sons = viewChild<ElementRef<HTMLDivElement>>('sons');

  readonly id = this.route.snapshot.paramMap.get('id') ?? '';
  readonly etape = signal<Etape>('chargement');
  readonly infos = signal<InfosVisio | null>(null);
  readonly erreur = signal<string | null>(null);

  // ---------- Préparation (test du micro et de la caméra) ----------
  /** Lot 10 : caméra coupée au départ en mode économie de données (on peut l'allumer) */
  readonly economie = inject(EconomieDonnees).actif();
  readonly cameraVoulue = signal(!this.economie);
  readonly micro = signal(true);
  readonly niveauMicro = signal(0);
  readonly appareilsPrets = signal(false);
  readonly erreurAppareils = signal<string | null>(null);
  private pistes: LocalTrack[] = [];
  private contexteAudio: AudioContext | null = null;
  private animation = 0;

  // ---------- Appel ----------
  private room: Room | null = null;
  private lk: typeof import('livekit-client') | null = null;
  readonly presents = signal<Present[]>([]);
  readonly cameraActive = signal(false);
  readonly avis = signal<string | null>(null);
  readonly panneau = signal<'chat' | 'notes' | 'telephone' | null>(null);
  readonly messages = signal<MessageChat[]>([]);
  readonly nonLus = signal(0);
  readonly texteChat = signal('');
  readonly notes = signal<NoteInterne[] | null>(null);
  readonly texteNote = signal('');
  readonly envoiNote = signal(false);
  private minuterie: ReturnType<typeof setInterval> | null = null;

  readonly recruteur = computed(() => this.infos()?.role === 'recruteur');
  /** Salle d'attente : l'autre côté n'est pas encore arrivé */
  readonly enAttente = computed(() => {
    const autre = this.recruteur() ? 'candidat' : 'recruteur';
    return !this.presents().some((p) => p.role === autre);
  });
  readonly lienRetour = computed(() => this.recruteur()
    ? `/entreprisedashboard/afficher/${this.infos()?.offre.id ?? ''}` : '/dashboardetudiant/candidature');

  ngOnInit(): void {
    this.charger();
  }

  ngOnDestroy(): void {
    this.quitter(false);
    this.arreterPistes();
    if (this.minuterie) clearInterval(this.minuterie);
  }

  charger(): void {
    this.visio.infos(this.id).subscribe({
      next: (infos) => {
        this.infos.set(infos);
        if (this.etape() === 'appel' || this.etape() === 'connexion') return;
        this.etape.set(infos.etat === 'ouverte' ? (this.etape() === 'quittee' ? 'quittee' : 'preparation') : infos.etat);
        // Trop tôt : on vérifie chaque demi-minute si la salle est ouverte
        if (infos.etat === 'trop_tot' && !this.minuterie) this.minuterie = setInterval(() => this.charger(), 30_000);
        if (infos.etat !== 'trop_tot' && this.minuterie) { clearInterval(this.minuterie); this.minuterie = null; }
      },
      error: (err) => {
        this.erreur.set(messageErreurApi(err, 'Entretien introuvable.'));
        this.etape.set('erreur');
      },
    });
  }

  private async livekit(): Promise<typeof import('livekit-client')> {
    this.lk ??= await import('livekit-client');
    return this.lk;
  }

  /** Démarre le micro (et la caméra si voulue) pour vérifier avant d'entrer */
  async testerAppareils(): Promise<void> {
    this.erreurAppareils.set(null);
    this.arreterPistes();
    try {
      const lk = await this.livekit();
      this.pistes = await lk.createLocalTracks({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: this.cameraVoulue() ? { resolution: lk.VideoPresets.h360.resolution } : false,
      });
      const video = this.pistes.find((p) => p.kind === lk.Track.Kind.Video) as LocalVideoTrack | undefined;
      const el = this.apercu()?.nativeElement;
      if (video && el) video.attach(el);
      const audio = this.pistes.find((p) => p.kind === lk.Track.Kind.Audio) as LocalAudioTrack | undefined;
      if (audio) this.mesurerMicro(audio.mediaStreamTrack);
      this.appareilsPrets.set(true);
    } catch (e) {
      const nom = (e as { name?: string })?.name;
      this.erreurAppareils.set(nom === 'NotAllowedError'
        ? 'Autorisez le micro (et la caméra) dans votre navigateur, puis réessayez.'
        : nom === 'NotFoundError' ? 'Aucun micro trouvé sur cet appareil.' : 'Le micro ou la caméra ne répond pas. Réessayez.');
      this.appareilsPrets.set(false);
    }
  }

  async basculerCameraPreparation(): Promise<void> {
    this.cameraVoulue.update((v) => !v);
    if (this.appareilsPrets()) await this.testerAppareils();
  }

  private mesurerMicro(piste: MediaStreamTrack): void {
    try {
      this.contexteAudio?.close();
      this.contexteAudio = new AudioContext();
      const analyse = this.contexteAudio.createAnalyser();
      analyse.fftSize = 256;
      this.contexteAudio.createMediaStreamSource(new MediaStream([piste])).connect(analyse);
      const donnees = new Uint8Array(analyse.frequencyBinCount);
      const boucle = () => {
        analyse.getByteFrequencyData(donnees);
        const moyenne = donnees.reduce((a, b) => a + b, 0) / donnees.length;
        this.niveauMicro.set(Math.min(1, moyenne / 60));
        this.animation = requestAnimationFrame(boucle);
      };
      boucle();
    } catch {
      // Mesure facultative : sans Web Audio, on n'affiche simplement pas la jauge
    }
  }

  private arreterMesure(): void {
    cancelAnimationFrame(this.animation);
    this.contexteAudio?.close().catch(() => {});
    this.contexteAudio = null;
    this.niveauMicro.set(0);
  }

  private arreterPistes(): void {
    this.arreterMesure();
    this.pistes.forEach((p) => { p.detach(); p.stop(); });
    this.pistes = [];
  }

  /** Entrer dans la salle : jeton de l'API puis connexion au serveur LiveKit */
  rejoindre(): void {
    this.etape.set('connexion');
    this.erreur.set(null);
    this.visio.jeton(this.id).subscribe({
      next: async ({ url, jeton }) => {
        try {
          await this.connecter(url, jeton);
        } catch {
          this.erreur.set('Connexion impossible. Vérifiez votre réseau, ou passez au téléphone.');
          this.etape.set('preparation');
        }
      },
      error: (err) => {
        this.erreur.set(messageErreurApi(err, 'La salle n\'est pas disponible.'));
        this.etape.set('preparation');
        this.charger();
      },
    });
  }

  private async connecter(url: string, jeton: string): Promise<void> {
    const lk = await this.livekit();
    const room = new lk.Room({
      adaptiveStream: true,
      dynacast: true,
      // Vidéo légère par défaut (réseaux mobiles)
      videoCaptureDefaults: { resolution: lk.VideoPresets.h360.resolution },
      publishDefaults: { simulcast: false, videoEncoding: { maxBitrate: 300_000, maxFramerate: 15 } },
    });
    this.room = room;

    room
      .on(lk.RoomEvent.ParticipantConnected, () => this.majPresents())
      .on(lk.RoomEvent.ParticipantDisconnected, (p: RemoteParticipant) => { this.retirerMedias(p.identity); this.majPresents(); })
      .on(lk.RoomEvent.TrackSubscribed, (piste: RemoteTrack, _pub, p: RemoteParticipant) => { this.afficherPiste(piste, p); this.majPresents(); })
      .on(lk.RoomEvent.TrackUnsubscribed, (piste: RemoteTrack) => { piste.detach().forEach((el) => el.closest('.tuile')?.remove() ?? el.remove()); this.majPresents(); })
      .on(lk.RoomEvent.TrackMuted, () => this.majPresents())
      .on(lk.RoomEvent.TrackUnmuted, () => this.majPresents())
      .on(lk.RoomEvent.DataReceived, (donnees: Uint8Array, p?: RemoteParticipant, _k?: unknown, sujet?: string) => this.recevoir(donnees, p, sujet))
      .on(lk.RoomEvent.ConnectionQualityChanged, (qualite: unknown, p: Participant) => {
        // Connexion faible : on coupe sa propre caméra pour garder le son
        if (p.identity === room.localParticipant.identity && qualite === lk.ConnectionQuality.Poor && this.cameraActive()) {
          room.localParticipant.setCameraEnabled(false).then(() => this.cameraActive.set(false));
          this.avis.set('Connexion faible : votre caméra est coupée pour garder le son. Vous pouvez la rallumer.');
        }
      })
      .on(lk.RoomEvent.Reconnecting, () => this.avis.set('Connexion perdue, reconnexion en cours…'))
      .on(lk.RoomEvent.Reconnected, () => this.avis.set(null))
      .on(lk.RoomEvent.Disconnected, () => { this.room = null; if (this.etape() === 'appel') this.etape.set('quittee'); });

    await room.connect(url, jeton);
    this.arreterMesure();
    for (const piste of this.pistes) await room.localParticipant.publishTrack(piste);
    try {
      await room.localParticipant.setMicrophoneEnabled(this.micro());
    } catch {
      this.avis.set('Le micro ne répond pas. Utilisez les messages ou passez au téléphone.');
    }
    // Appareils non testés avant d'entrer : la caméra s'allume si elle est voulue
    if (this.cameraVoulue() && !this.pistes.some((p) => p.kind === lk.Track.Kind.Video)) {
      try {
        const pub = await room.localParticipant.setCameraEnabled(true, { resolution: lk.VideoPresets.h360.resolution });
        const el = this.apercu()?.nativeElement;
        if (pub?.videoTrack && el) pub.videoTrack.attach(el);
      } catch {
        this.avis.set('La caméra ne répond pas. L\'entretien continue en audio.');
      }
    }
    this.cameraActive.set(room.localParticipant.isCameraEnabled);
    this.etape.set('appel');
    this.majPresents();
  }

  private role(p: Participant): 'candidat' | 'recruteur' {
    try { return JSON.parse(p.metadata ?? '{}').role === 'candidat' ? 'candidat' : 'recruteur'; } catch { return 'recruteur'; }
  }

  private majPresents(): void {
    const room = this.room;
    if (!room || !this.lk) return;
    const lk = this.lk;
    this.presents.set([...room.remoteParticipants.values()].map((p) => ({
      identite: p.identity, nom: p.name || p.identity, role: this.role(p),
      video: [...p.videoTrackPublications.values()].some((pub) => pub.isSubscribed && !pub.isMuted && pub.source === lk.Track.Source.Camera),
    })));
  }

  private afficherPiste(piste: RemoteTrack, p: RemoteParticipant): void {
    if (!this.lk) return;
    // Une seule fois par piste (les événements peuvent se répéter à la reconnexion)
    const cle = piste.sid ?? `${p.identity}-${piste.kind}`;
    if (document.querySelector(`[data-piste="${CSS.escape(cle)}"]`)) return;
    if (piste.kind === this.lk.Track.Kind.Audio) {
      const el = piste.attach();
      el.dataset['identite'] = p.identity;
      el.dataset['piste'] = cle;
      this.sons()?.nativeElement.appendChild(el);
      return;
    }
    const tuile = document.createElement('div');
    tuile.className = 'tuile';
    tuile.dataset['identite'] = p.identity;
    tuile.dataset['piste'] = cle;
    const video = piste.attach() as HTMLVideoElement;
    video.setAttribute('playsinline', '');
    const nom = document.createElement('span');
    nom.className = 'tuile-nom';
    nom.textContent = p.name || p.identity;
    tuile.append(video, nom);
    this.scene()?.nativeElement.appendChild(tuile);
  }

  private retirerMedias(identite: string): void {
    document.querySelectorAll(`[data-identite="${CSS.escape(identite)}"]`).forEach((el) => el.remove());
  }

  async basculerMicro(): Promise<void> {
    const actif = !this.micro();
    this.micro.set(actif);
    await this.room?.localParticipant.setMicrophoneEnabled(actif);
  }

  async basculerCamera(): Promise<void> {
    const room = this.room;
    if (!room || !this.lk) return;
    const active = !this.cameraActive();
    try {
      const pub = await room.localParticipant.setCameraEnabled(active, { resolution: this.lk.VideoPresets.h360.resolution });
      this.cameraActive.set(active);
      const el = this.apercu()?.nativeElement;
      if (active && pub?.videoTrack && el) pub.videoTrack.attach(el);
      if (active) this.avis.set(null);
    } catch {
      this.avis.set('La caméra ne répond pas. L\'entretien continue en audio.');
    }
  }

  // ---------- Chat, signaux et « Passer au téléphone » ----------

  private envoyer(sujet: 'chat' | 'signal', contenu: object): void {
    const octets = new TextEncoder().encode(JSON.stringify(contenu));
    this.room?.localParticipant.publishData(octets, { reliable: true, topic: sujet }).catch(() => this.avis.set('Message non envoyé. Réessayez.'));
  }

  envoyerChat(): void {
    const texte = this.texteChat().trim().slice(0, 500);
    if (!texte || !this.room) return;
    this.envoyer('chat', { texte });
    this.messages.update((m) => [...m, { de: 'Vous', texte, heure: new Date(), moi: true }]);
    this.texteChat.set('');
  }

  private recevoir(donnees: Uint8Array, p: RemoteParticipant | undefined, sujet: string | undefined): void {
    let contenu: { texte?: string; type?: string } = {};
    try { contenu = JSON.parse(new TextDecoder().decode(donnees)); } catch { return; }
    const nom = p?.name || 'Participant';
    if (sujet === 'chat' && typeof contenu.texte === 'string') {
      this.messages.update((m) => [...m, { de: nom, texte: contenu.texte!.slice(0, 500), heure: new Date(), moi: false }]);
      if (this.panneau() !== 'chat') this.nonLus.update((n) => n + 1);
    } else if (sujet === 'signal' && contenu.type === 'telephone') {
      this.avis.set('Le recruteur va vous appeler sur votre téléphone.');
    } else if (sujet === 'signal' && contenu.type === 'appel' && this.recruteur()) {
      this.avis.set('La personne candidate demande à être appelée par téléphone.');
      this.panneau.set('telephone');
    }
  }

  ouvrir(panneau: 'chat' | 'notes' | 'telephone'): void {
    this.panneau.set(this.panneau() === panneau ? null : panneau);
    if (panneau === 'chat') this.nonLus.set(0);
    if (panneau === 'notes' && this.notes() === null) {
      this.recrutement.notes(this.id).subscribe({ next: (r) => this.notes.set(r.notes), error: () => this.notes.set([]) });
    }
  }

  passerAuTelephone(): void {
    if (this.recruteur()) {
      this.panneau.set('telephone');
      this.envoyer('signal', { type: 'telephone' });
    } else {
      this.envoyer('signal', { type: 'appel' });
      this.avis.set('Votre demande est envoyée : le recruteur va vous appeler au numéro de votre profil.');
    }
  }

  lienTel(tel: string): string {
    return 'tel:' + tel.replace(/[^0-9+]/g, '');
  }

  ajouterNote(): void {
    const texte = this.texteNote().trim();
    if (!texte || this.envoiNote()) return;
    this.envoiNote.set(true);
    this.recrutement.ajouterNote(this.id, texte).subscribe({
      next: (r) => { this.notes.update((n) => [r.note, ...(n ?? [])]); this.texteNote.set(''); this.envoiNote.set(false); },
      error: (err) => { this.avis.set(messageErreurApi(err, 'La note n\'a pas été enregistrée.')); this.envoiNote.set(false); },
    });
  }

  quitter(changerEtape = true): void {
    const room = this.room;
    this.room = null;
    room?.disconnect().catch(() => {});
    this.arreterPistes();
    this.cameraActive.set(false);
    this.presents.set([]);
    this.scene()?.nativeElement.querySelectorAll('.tuile').forEach((el) => el.remove());
    this.sons()?.nativeElement.replaceChildren();
    if (changerEtape) { this.etape.set('quittee'); this.appareilsPrets.set(false); }
  }

  revenir(): void {
    this.etape.set('preparation');
    this.charger();
  }
}
