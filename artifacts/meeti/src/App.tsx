import { type ButtonHTMLAttributes, type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ClerkProvider, Show, SignIn, SignUp, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { ptBR } from '@clerk/localizations';
import { shadcn } from '@clerk/themes';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import {
  Activity, ArrowLeft, ArrowRight, ArrowUpRight, Bell, BriefcaseBusiness,
  Check, CheckCircle2, CircleAlert, CircleHelp, Clock3, Computer, FileText,
  Headphones, House, Laptop, LogOut, MapPin, Menu, MonitorCog, Plus, Search,
  ShieldCheck, SlidersHorizontal, Star, Ticket, Users, Wifi, X,
} from 'lucide-react';
import {
  Route, Router as WouterRouter, Switch, Link, Redirect, useLocation, useParams,
} from 'wouter';
import {
  useAcceptProposal, useCancelTicket, useCompleteService, useCreateProposal, useCreateTicket,
  useGetAdminOverview, useGetDashboard, useGetMyProfile, useGetTicket, useHealthCheck, useListAvailableTickets,
  useListCategories, useListMyProposals, useListNotifications, useListTicketProposals,
  useListTicketHistory,
  useListTickets, useMarkNotificationRead, useReviewService, useSaveMyProfile, useStartService,
  useGetService, useListTicketAttachments, useRequestUploadUrl, useAddTicketAttachment,
  useListAdminUsers, useUpdateAdminUserStatus,
  useUpdateProposal, getGetDashboardQueryKey, getGetMyProfileQueryKey,
  getGetTicketQueryKey, getGetServiceQueryKey, getListTicketAttachmentsQueryKey,
  getListTicketHistoryQueryKey,
  getListAdminUsersQueryKey,
  getListAvailableTicketsQueryKey,
  getListMyProposalsQueryKey, getListNotificationsQueryKey, getListTicketProposalsQueryKey,
  getListTicketsQueryKey,
} from '@workspace/api-client-react';
import type {
  Notification, ProfileInput, Proposal, ServiceCompletionInput, Ticket as TicketRecord,
  TicketInput,
} from '@workspace/api-client-react';

const queryClient = new QueryClient();
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const clerkPubKey = publishableKeyFromHost(window.location.hostname, import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const money = (cents: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
const date = (raw: string) => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(raw));
const statusNames: Record<string, string> = {
  open: 'Aberto', awaiting_choice: 'Aguardando escolha', accepted: 'Profissional escolhido',
  in_service: 'Em atendimento', completed: 'Concluído', cancelled: 'Cancelado',
  pending: 'Aguardando resposta', declined: 'Recusada', withdrawn: 'Retirada', expired: 'Expirada',
};
const eventNames: Record<string, string> = {
  ticket_opened: 'Chamado aberto',
  proposal_received: 'Proposta recebida',
  proposal_updated: 'Proposta atualizada',
  proposal_withdrawn: 'Proposta retirada',
  proposal_accepted: 'Profissional escolhido',
  ticket_cancelled: 'Chamado cancelado',
  service_started: 'Atendimento iniciado',
  service_completed: 'Atendimento concluído',
  service_reviewed: 'Avaliação registrada',
};
const urgencyNames: Record<string, string> = { low: 'Baixa', medium: 'Normal', high: 'Alta', critical: 'Crítica' };
const modalityName: Record<string, string> = { remote: 'Remoto', onsite: 'Presencial' };

function stripBase(path: string) {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: '#23695b', colorForeground: '#25313b', colorMutedForeground: '#68747b',
    colorDanger: '#b6433d', colorBackground: '#fffdf8', colorInput: '#fffdf8',
    colorInputForeground: '#25313b', colorNeutral: '#dedbd2', fontFamily: 'DM Sans',
    borderRadius: '0.8rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-[#fffdf8] rounded-2xl w-[440px] max-w-full overflow-hidden',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-[#25313b] font-bold', headerSubtitle: 'text-[#68747b]',
    socialButtonsBlockButtonText: 'text-[#25313b] font-semibold',
    formFieldLabel: 'text-[#25313b] font-semibold', footerActionLink: 'text-[#23695b] font-semibold',
    footerActionText: 'text-[#68747b]', dividerText: 'text-[#68747b]',
    identityPreviewEditButton: 'text-[#23695b]', formFieldSuccessText: 'text-[#23695b]',
    alertText: 'text-[#25313b]', logoBox: 'mx-auto', logoImage: 'max-h-9',
    socialButtonsBlockButton: 'border-[#dedbd2] bg-[#fffdf8]',
    formButtonPrimary: 'bg-[#23695b] hover:bg-[#1d574c] text-white',
    formFieldInput: 'border-[#dedbd2] bg-[#fffdf8] text-[#25313b]',
    footerAction: 'text-[#68747b]', dividerLine: 'bg-[#dedbd2]', alert: 'border-[#dedbd2]',
    otpCodeFieldInput: 'border-[#dedbd2]', formFieldRow: 'gap-2', main: 'gap-5',
  },
};

function Logo({ light = false }: { light?: boolean }) {
  return <Link href="/" className="inline-flex items-center gap-2.5" aria-label="MEETI início">
    <span className={`grid size-9 place-items-center rounded-xl ${light ? 'bg-white/12' : 'bg-[#e2eee8]'}`}>
      <span className={`relative size-[19px] rounded-[6px] border-[2.5px] ${light ? 'border-[#e9be7d]' : 'border-[#23695b]'}`}>
        <span className={`absolute -right-[6px] -bottom-[5px] size-[11px] rounded-[4px] border-[2.5px] ${light ? 'border-[#fff6e8] bg-[#214f49]' : 'border-[#fffdf8] bg-[#e2eee8]'}`} />
      </span>
    </span>
    <span className={`font-serif text-[21px] font-extrabold tracking-[-1.1px] ${light ? 'text-[#fffaf2]' : 'text-[#203139]'}`}>meeti<span className="text-[#e5b46d]">.</span></span>
  </Link>;
}

function Button({ children, className = '', variant = 'primary', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'outline' | 'quiet' }) {
  const kind = variant === 'primary' ? 'btn-primary' : variant === 'outline' ? 'border border-[#d9d6ce] bg-[#fffdf8] text-[#293840] hover:border-[#23695b] hover:text-[#23695b]' : 'text-[#59666b] hover:bg-[#f2efe7]';
  return <button {...props} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition disabled:pointer-events-none disabled:opacity-55 ${kind} ${className}`} />;
}

function LinkButton({ href, children, variant = 'primary' }: { href: string; children: ReactNode; variant?: 'primary' | 'outline' }) {
  const style = variant === 'primary'
    ? 'btn-primary'
    : 'border border-[#d9d6ce] bg-[#fffdf8] text-[#293840] hover:border-[#23695b] hover:text-[#23695b]';
  return <Link href={href} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${style}`}>{children}</Link>;
}

function PageTitle({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) {
  return <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end rise-in">
    <div>{eyebrow && <p className="mb-2 text-[11px] font-bold uppercase tracking-[.16em] text-[#287260]">{eyebrow}</p>}
      <h1 className="font-serif text-[30px] font-extrabold tracking-[-1.25px] text-[#24333b] sm:text-[36px]">{title}</h1>
      {description && <p className="mt-2 max-w-2xl text-sm leading-6 text-[#69767b]">{description}</p>}
    </div>{action && <div className="shrink-0">{action}</div>}
  </div>;
}

function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-label="Carregando conteúdo" />;
}

function LoadingPanel() {
  return <div className="space-y-4" aria-live="polite"><Skeleton className="h-28 w-full" /><Skeleton className="h-28 w-full" /><Skeleton className="h-28 w-full" /></div>;
}

function ErrorPanel({ retry, message = 'Não foi possível carregar estas informações.' }: { retry?: () => void; message?: string }) {
  return <div className="surface rounded-2xl p-7 text-center" role="alert">
    <CircleAlert className="mx-auto mb-3 size-7 text-[#b6433d]" />
    <h3 className="font-serif text-lg font-bold">Algo não saiu como esperado</h3><p className="mt-1 text-sm text-[#68747b]">{message}</p>
    {retry && <Button variant="outline" className="mt-4" onClick={retry}>Tentar novamente</Button>}
  </div>;
}

function EmptyPanel({ title, detail, action }: { title: string; detail: string; action?: ReactNode }) {
  return <div className="surface rounded-2xl px-7 py-12 text-center">
    <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-[#e8f0eb] text-[#287260]"><Computer className="size-6" /></span>
    <h3 className="font-serif text-xl font-bold tracking-tight">{title}</h3><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#69767b]">{detail}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>;
}

function StatusPill({ status }: { status: string }) {
  const colors: Record<string, string> = {
    open: 'bg-[#e7f1eb] text-[#286c58]', awaiting_choice: 'bg-[#fbf0dc] text-[#9b6a1e]',
    accepted: 'bg-[#e9eff3] text-[#456477]', in_service: 'bg-[#e8eff4] text-[#38627a]',
    completed: 'bg-[#e7f1eb] text-[#286c58]', cancelled: 'bg-[#f8e9e5] text-[#a54337]',
    pending: 'bg-[#fbf0dc] text-[#9b6a1e]', declined: 'bg-[#f8e9e5] text-[#a54337]',
    withdrawn: 'bg-[#efede7] text-[#68747b]', expired: 'bg-[#efede7] text-[#68747b]',
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${colors[status] ?? 'bg-[#efede7] text-[#68747b]'}`}>{statusNames[status] ?? status}</span>;
}

function HomePage() {
  return <>
    <Show when="signed-in"><Redirect to="/dashboard" /></Show>
    <Show when="signed-out"><Landing /></Show>
  </>;
}

function Landing() {
  const { data: categories, isLoading, isError: categoriesError, refetch: retryCategories } = useListCategories();
  const highlights = [
    { number: '01', title: 'Conte o que aconteceu', text: 'Descreva sua necessidade uma única vez. Sem repetir o problema para cada profissional.', icon: FileText },
    { number: '02', title: 'Compare com clareza', text: 'Receba propostas com preço, prazo, formato e condições antes de escolher.', icon: SlidersHorizontal },
    { number: '03', title: 'Acompanhe até resolver', text: 'Converse, acompanhe cada etapa do serviço e registre sua avaliação ao final.', icon: CheckCircle2 },
  ];
  return <div className="min-h-[100dvh] overflow-hidden bg-[#faf8f2]">
    <header className="absolute z-10 w-full px-5 py-5 sm:px-10 lg:px-16">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between">
        <Logo light />
        <nav className="hidden items-center gap-8 text-sm font-semibold text-white/75 md:flex">
          <a href="#como-funciona" className="transition hover:text-white">Como funciona</a>
          <a href="#especialidades" className="transition hover:text-white">Especialidades</a>
          <a href="#para-tecnicos" className="transition hover:text-white">Para profissionais</a>
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/sign-in" className="hidden rounded-xl px-4 py-2.5 text-sm font-bold text-white/85 transition hover:bg-white/10 sm:inline-flex">Entrar</Link>
          <Link href="/sign-up" className="inline-flex items-center gap-2 rounded-xl bg-[#edc17c] px-4 py-2.5 text-sm font-extrabold text-[#253139] transition hover:-translate-y-0.5 hover:bg-[#f3ce91]">Criar conta <ArrowRight className="size-4" /></Link>
        </div>
      </div>
    </header>
    <section className="landing-hero relative flex min-h-[730px] items-center px-5 pb-16 pt-28 text-[#fffaf2] sm:px-10 lg:min-h-[770px] lg:px-16">
      <div className="hero-grid absolute inset-0 opacity-60" />
      <div className="absolute -right-32 top-40 size-[530px] rounded-full border border-white/10 lg:right-[11%]">
        <div className="absolute inset-11 rounded-full border border-white/10" /><div className="absolute inset-24 rounded-full border border-white/10" />
        <div className="absolute left-[16%] top-[24%] size-4 rounded-full bg-[#edc17c] shadow-[0_0_0_10px_rgba(237,193,124,.12)]" />
      </div>
      <div className="relative mx-auto grid w-full max-w-[1280px] gap-12 lg:grid-cols-[1.05fr_.95fr] lg:items-center">
        <div className="max-w-[680px] rise-in">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[.07] px-3.5 py-2 text-xs font-semibold text-[#f4d7a6]">
            <span className="size-1.5 rounded-full bg-[#efc37f]" /> Tecnologia boa começa com gente de confiança
          </div>
          <h1 className="font-serif text-[48px] font-extrabold leading-[1.02] tracking-[-2.5px] sm:text-[64px] lg:text-[76px]">
            Seu problema de TI.<br /><span className="text-[#edc17c]">Uma solução</span><br />bem escolhida.
          </h1>
          <p className="mt-6 max-w-[510px] text-base leading-7 text-white/70 sm:text-lg">Encontre profissionais independentes, compare propostas transparentes e acompanhe o serviço do primeiro contato à resolução.</p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link href="/sign-up" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#edc17c] px-6 text-sm font-extrabold text-[#26353b] transition hover:-translate-y-0.5 hover:shadow-lg">Preciso de suporte <ArrowRight className="size-4" /></Link>
            <Link href="/sign-up" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/20 px-6 text-sm font-bold text-white transition hover:bg-white/10">Sou profissional de TI</Link>
          </div>
          <div className="mt-10 flex flex-wrap items-center gap-x-7 gap-y-3 text-xs font-semibold text-white/55">
            <span className="inline-flex items-center gap-2"><ShieldCheck className="size-4 text-[#edc17c]" /> Propostas sem compromisso</span>
            <span className="inline-flex items-center gap-2"><MapPin className="size-4 text-[#edc17c]" /> Atendimento local ou remoto</span>
          </div>
        </div>
        <div className="relative hidden min-h-[435px] lg:block rise-in delay-2">
          <div className="absolute right-8 top-4 w-[410px] rotate-[2deg] rounded-[28px] border border-white/15 bg-[#f8f5ed] p-5 text-[#25333b] shadow-[0_35px_90px_rgba(9,25,25,.32)]">
            <div className="flex items-center justify-between border-b border-[#e8e3d8] pb-4">
              <div><p className="text-[10px] font-bold uppercase tracking-[.14em] text-[#658074]">Solicitação MEETI</p><p className="mt-1 font-serif text-lg font-extrabold">Rede do escritório instável</p></div>
              <span className="rounded-full bg-[#fbf0dc] px-2.5 py-1 text-[10px] font-bold text-[#9b6a1e]">Em comparação</span>
            </div>
            <div className="space-y-3 py-4">
              {[0, 1].map((quote, i) => <div key={quote} className={`flex items-center gap-3 rounded-2xl border p-3 ${i === 0 ? 'border-[#2c7966]/30 bg-[#f4f8f5]' : 'border-[#e9e4da] bg-white/60'}`}>
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#dbe9e2] text-[#23695b]"><Computer className="size-4" /></span>
                <div className="min-w-0 flex-1"><p className="text-sm font-bold">Proposta recebida</p><p className="truncate text-[11px] text-[#768084]">Valor, prazo e condições para comparar</p></div>
                <ArrowRight className="size-4 text-[#88948f]" />
              </div>)}
            </div>
            <div className="flex items-center justify-between rounded-xl bg-[#22383a] px-4 py-3 text-white"><span className="text-xs font-semibold text-white/70">Escolha com calma. Resolva com confiança.</span><ArrowRight className="size-4 text-[#edc17c]" /></div>
          </div>
          <div className="absolute bottom-4 left-4 flex items-center gap-3 rounded-2xl border border-white/30 bg-[#fffaf2] px-4 py-3 text-[#25333b] shadow-xl">
            <span className="grid size-10 place-items-center rounded-xl bg-[#e2eee8] text-[#23695b]"><Wifi className="size-5" /></span>
            <div><p className="text-[10px] font-bold uppercase tracking-wider text-[#78827e]">Do chamado ao cuidado</p><p className="text-sm font-extrabold">Tudo num só lugar</p></div>
          </div>
        </div>
      </div>
    </section>
    <section className="border-b border-[#e8e2d8] bg-[#fbf8f1] px-5 py-8 sm:px-10 lg:px-16">
      <div className="mx-auto flex max-w-[1280px] flex-col justify-between gap-5 sm:flex-row sm:items-center">
        <p className="max-w-[300px] text-sm font-semibold leading-6 text-[#657176]">Suporte técnico pensado para o ritmo de quem faz o negócio acontecer.</p>
        <div className="flex flex-wrap gap-2">{['Empresas locais', 'Pequenos negócios', 'Profissionais independentes'].map(item => <span key={item} className="rounded-full border border-[#dedbd2] px-3.5 py-2 text-xs font-bold text-[#45565c]">{item}</span>)}</div>
      </div>
    </section>
    <section id="como-funciona" className="px-5 py-24 sm:px-10 lg:px-16 lg:py-28">
      <div className="mx-auto max-w-[1280px]">
        <div className="mb-14 grid gap-5 md:grid-cols-[1fr_.7fr] md:items-end"><div>
          <p className="mb-3 text-xs font-extrabold uppercase tracking-[.16em] text-[#287260]">Um processo simples, do seu jeito</p>
          <h2 className="max-w-2xl font-serif text-[38px] font-extrabold leading-[1.06] tracking-[-1.7px] sm:text-[52px]">Mais clareza em cada decisão.</h2>
        </div><p className="max-w-md text-sm leading-7 text-[#68747b]">Do primeiro relato à última confirmação, a MEETI mantém as informações do serviço organizadas e fáceis de acompanhar.</p></div>
        <div className="grid gap-4 md:grid-cols-3">{highlights.map((item, i) => {
          const Icon = item.icon;
          return <article key={item.number} className={`surface group rounded-[22px] p-6 transition duration-300 hover:-translate-y-1 hover:shadow-xl ${i === 1 ? 'md:translate-y-5' : ''}`}>
            <div className="mb-8 flex items-center justify-between"><span className="font-mono text-xs font-bold text-[#9b9a8e]">{item.number} / 03</span><span className="grid size-11 place-items-center rounded-2xl bg-[#e7efe9] text-[#287260] transition group-hover:bg-[#287260] group-hover:text-white"><Icon className="size-5" /></span></div>
            <h3 className="font-serif text-xl font-extrabold">{item.title}</h3><p className="mt-3 text-sm leading-6 text-[#68747b]">{item.text}</p>
          </article>;
        })}</div>
      </div>
    </section>
    <section id="especialidades" className="bg-[#e9eee8] px-5 py-20 sm:px-10 lg:px-16">
      <div className="mx-auto grid max-w-[1280px] gap-12 lg:grid-cols-[.75fr_1.25fr]">
        <div><p className="mb-3 text-xs font-extrabold uppercase tracking-[.16em] text-[#287260]">Suporte que entende seu contexto</p><h2 className="font-serif text-[38px] font-extrabold leading-[1.05] tracking-[-1.5px]">O tipo certo de ajuda, sem complicar.</h2><p className="mt-5 text-sm leading-7 text-[#68747b]">Encontre profissionais em diferentes frentes de tecnologia, com opções de atendimento presencial e remoto.</p><Link href="/sign-up" className="mt-7 inline-flex items-center gap-2 text-sm font-extrabold text-[#23695b]">Ver profissionais disponíveis <ArrowRight className="size-4" /></Link></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {isLoading ? [1, 2, 3, 4, 5, 6].map(i => <Skeleton key={i} className="h-[100px]" />) : (categories ?? []).slice(0, 6).map((category, i) => {
            const icons = [Laptop, Wifi, MonitorCog, ShieldCheck, Computer, Headphones];
            const Icon = icons[i % icons.length];
            return <div key={category.id} className="rounded-2xl border border-[#d8e0d8] bg-[#f8faf6] p-4 transition hover:-translate-y-1 hover:border-[#9ebbb0]">
              <Icon className="mb-5 size-5 text-[#287260]" /><p className="text-sm font-extrabold">{category.name}</p>
            </div>;
          })}
          {categoriesError && <div className="col-span-full rounded-2xl border border-[#e3c9bd] bg-[#fff7f2] p-4 text-sm text-[#8f4438]"><p>Não foi possível carregar as especialidades.</p><button type="button" onClick={() => retryCategories()} className="mt-2 font-bold underline">Tentar novamente</button></div>}
          {!isLoading && !categoriesError && !categories?.length && <p className="col-span-full text-sm text-[#68747b]">As especialidades estarão disponíveis em breve.</p>}
        </div>
      </div>
    </section>
    <section id="para-tecnicos" className="px-5 py-24 sm:px-10 lg:px-16"><div className="mx-auto grid max-w-[1280px] items-center gap-10 rounded-[28px] bg-[#253f40] px-7 py-10 text-[#fffaf2] sm:px-12 lg:grid-cols-[1fr_auto] lg:px-16 lg:py-14">
      <div><p className="mb-3 text-xs font-extrabold uppercase tracking-[.16em] text-[#edc17c]">Para quem resolve</p><h2 className="max-w-2xl font-serif text-[34px] font-extrabold leading-tight tracking-[-1px] sm:text-[44px]">Seu trabalho merece bons clientes e acordos claros.</h2><p className="mt-4 max-w-xl text-sm leading-7 text-white/65">Apresente sua experiência, escolha oportunidades compatíveis e envie propostas organizadas pelo seu valor.</p></div>
      <Link href="/sign-up" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#edc17c] px-5 text-sm font-extrabold text-[#253139] transition hover:-translate-y-0.5">Conheça a MEETI <ArrowRight className="size-4" /></Link>
    </div></section>
    <footer className="border-t border-[#e5e0d7] px-5 py-7 sm:px-10 lg:px-16"><div className="mx-auto flex max-w-[1280px] flex-col justify-between gap-4 sm:flex-row sm:items-center"><Logo /><p className="text-xs text-[#7b8586]">Tecnologia mais perto de quem precisa.</p><p className="text-xs text-[#7b8586]">MEETI · Brasil</p></div></footer>
  </div>;
}

function AuthScreen({ mode }: { mode: 'in' | 'up' }) {
  return <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#e9eee8] px-4 py-10">
    <div className="mb-6"><Logo /></div>
    <div className="w-full max-w-[480px] rounded-[28px] border border-[#dedbd2] bg-[#fffdf8] p-3 shadow-[0_24px_70px_rgba(32,49,57,.1)]">
      {mode === 'in'
        ? <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} forceRedirectUrl={`${basePath}/onboarding`} />
        : <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} forceRedirectUrl={`${basePath}/onboarding`} />}
    </div>
    <p className="mt-6 text-xs text-[#728080]">MEETI · Tecnologia com confiança, perto de você.</p>
  </div>;
}

function AuthBridge() {
  const [, setLocation] = useLocation();
  return <ClerkProvider
    publishableKey={clerkPubKey}
    proxyUrl={clerkProxyUrl}
    appearance={clerkAppearance}
    signInUrl={`${basePath}/sign-in`}
    signUpUrl={`${basePath}/sign-up`}
    localization={{
      ...ptBR,
      signIn: { ...ptBR.signIn, start: { ...ptBR.signIn?.start, title: 'Boas-vindas de volta', subtitle: 'Entre para continuar com seus serviços.' } },
      signUp: { ...ptBR.signUp, start: { ...ptBR.signUp?.start, title: 'Crie sua conta MEETI', subtitle: 'A tecnologia certa começa por aqui.' } },
    }}
    routerPush={(to) => setLocation(stripBase(to))}
    routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
  >
    <QueryClientProvider client={queryClient}>
      <ClerkCacheInvalidator />
      <Switch>
        <Route path="/" component={HomePage} />
        <Route path="/sign-in/*?" component={() => <AuthScreen mode="in" />} />
        <Route path="/sign-up/*?" component={() => <AuthScreen mode="up" />} />
        <Route path="/onboarding" component={ProtectedOnboarding} />
        <Route path="/dashboard" component={ProtectedDashboard} />
        <Route path="/tickets" component={ProtectedTickets} />
        <Route path="/tickets/new" component={ProtectedTicketCreate} />
        <Route path="/tickets/:ticketId" component={ProtectedTicketDetail} />
        <Route path="/available" component={ProtectedAvailableTickets} />
        <Route path="/proposals/my" component={ProtectedMyProposals} />
        <Route path="/services/:serviceId" component={ProtectedService} />
        <Route path="/notifications" component={ProtectedNotifications} />
        <Route path="/admin" component={ProtectedAdmin} />
        <Route component={NotFound} />
      </Switch>
    </QueryClientProvider>
  </ClerkProvider>;
}

function ClerkCacheInvalidator() {
  const cache = useQueryClient();
  const { addListener } = useClerk();
  const previousUserId = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const id = user?.id ?? null;
      if (previousUserId.current !== undefined && previousUserId.current !== id) cache.clear();
      previousUserId.current = id;
    });
    return unsubscribe;
  }, [addListener, cache]);
  return null;
}

function Protected({ children }: { children: ReactNode }) {
  return <><Show when="signed-out"><Redirect to="/sign-in" /></Show><Show when="signed-in">{children}</Show></>;
}
function ProtectedOnboarding() { return <Protected><OnboardingPage /></Protected>; }
function ProtectedDashboard() { return <Protected><AppFrame><DashboardPage /></AppFrame></Protected>; }
function ProtectedTickets() { return <Protected><AppFrame><TicketsPage /></AppFrame></Protected>; }
function ProtectedTicketCreate() { return <Protected><AppFrame><TicketCreatePage /></AppFrame></Protected>; }
function ProtectedTicketDetail() { return <Protected><AppFrame><TicketDetailPage /></AppFrame></Protected>; }
function ProtectedAvailableTickets() { return <Protected><AppFrame><AvailableTicketsPage /></AppFrame></Protected>; }
function ProtectedMyProposals() { return <Protected><AppFrame><MyProposalsPage /></AppFrame></Protected>; }
function ProtectedService() { return <Protected><AppFrame><ServicePage /></AppFrame></Protected>; }
function ProtectedNotifications() { return <Protected><AppFrame><NotificationsPage /></AppFrame></Protected>; }
function ProtectedAdmin() { return <Protected><AppFrame><AdminPage /></AppFrame></Protected>; }

function AppFrame({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [path] = useLocation();
  const [, setLocation] = useLocation();
  const { data: profile, isLoading, isError } = useGetMyProfile();
  const { data: health, isLoading: healthLoading } = useHealthCheck();
  const { signOut } = useClerk();
  useEffect(() => {
    if (!isLoading && isError) setLocation('/onboarding');
  }, [isError, isLoading, setLocation]);
  const navItems = useMemo(() => {
    const role = profile?.role;
    const core: { href: string; label: string; icon: typeof House }[] = [{ href: '/dashboard', label: 'Visão geral', icon: House }];
    if (role === 'client') core.push({ href: '/tickets', label: 'Meus chamados', icon: Ticket });
    if (role === 'technician') core.push({ href: '/available', label: 'Chamados disponíveis', icon: Search }, { href: '/proposals/my', label: 'Minhas propostas', icon: FileText });
    if (role === 'admin') core.push({ href: '/admin', label: 'Plataforma', icon: Activity });
    return [...core, { href: '/notifications', label: 'Notificações', icon: Bell }];
  }, [profile?.role]);
  return <div className="meeti-shell flex">
    <aside className={`app-sidebar fixed inset-y-0 left-0 z-40 flex w-[258px] flex-col px-4 py-5 transition-transform duration-300 lg:sticky lg:top-0 lg:h-[100dvh] lg:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
      <div className="mb-10 flex items-center justify-between px-2"><Logo light /><button className="rounded-lg p-2 text-white/70 lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Fechar menu"><X className="size-4" /></button></div>
      <p className="px-3 pb-3 text-[10px] font-bold uppercase tracking-[.18em] text-white/40">Seu espaço</p>
      <nav className="space-y-1">{navItems.map(item => {
        const Icon = item.icon;
        const active = path === item.href || (item.href === '/tickets' && path.startsWith('/tickets/'));
        return <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)} className={`nav-item flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-semibold ${active ? 'bg-white/12 text-white' : 'text-white/65 hover:bg-white/[.07] hover:text-white'}`}><Icon className={`size-[17px] ${active ? 'text-[#edc17c]' : ''}`} />{item.label}</Link>;
      })}</nav>
      <div className="mt-auto">
        {profile?.role === 'client' && <Link href="/tickets/new" className="mb-5 flex items-center justify-center gap-2 rounded-xl bg-[#edc17c] px-3 py-3 text-sm font-extrabold text-[#26353b] transition hover:-translate-y-0.5"><Plus className="size-4" /> Abrir chamado</Link>}
        <div className="rounded-2xl border border-white/10 bg-white/[.055] p-3">
          {isLoading ? <div className="flex items-center gap-3"><Skeleton className="size-9 rounded-xl" /><Skeleton className="h-3 w-24" /></div> : <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-white/10 text-xs font-extrabold text-[#f4d7a6]">{profile?.fullName?.split(/\s+/).slice(0, 2).map(s => s[0]).join('') ?? 'M'}</span>
            <div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-white">{profile?.fullName ?? 'Perfil MEETI'}</p><p className="text-[10px] capitalize text-white/45">{profile?.role === 'technician' ? 'Profissional' : profile?.role === 'admin' ? 'Administrador' : 'Cliente'}</p></div>
            <button type="button" onClick={() => signOut({ redirectUrl: basePath || '/' })} aria-label="Sair da conta" className="rounded-lg p-2 text-white/55 hover:bg-white/10 hover:text-white"><LogOut className="size-4" /></button>
          </div>}
        </div>
      </div>
    </aside>
    {mobileOpen && <button onClick={() => setMobileOpen(false)} className="fixed inset-0 z-30 bg-[#192b2e]/40 lg:hidden" aria-label="Fechar navegação" />}
    <main className="min-w-0 flex-1">
      <header className="sticky top-0 z-20 flex h-[70px] items-center justify-between border-b border-[#e8e2d8] bg-[#faf8f2]/90 px-4 backdrop-blur-xl sm:px-8">
        <div className="flex items-center gap-3"><button className="rounded-lg p-2 text-[#425259] hover:bg-[#eeece5] lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Abrir menu"><Menu className="size-5" /></button><div className="hidden text-[11px] font-bold uppercase tracking-[.14em] text-[#84908e] sm:block">MEETI <span className="mx-1.5 text-[#c2bfb5]">/</span> {navItems.find(i => i.href === path)?.label ?? 'Atendimento'}</div></div>
        <div className="flex items-center gap-2"><span className="hidden items-center gap-1.5 rounded-full bg-[#e7f1eb] px-2.5 py-1.5 text-[10px] font-bold text-[#286c58] md:inline-flex"><span className={`size-1.5 rounded-full ${healthLoading ? 'bg-[#d8ad67]' : health?.status === 'ok' ? 'bg-[#36856e]' : 'bg-[#b6433d]'}`} />{healthLoading ? 'Conectando' : health?.status === 'ok' ? 'Plataforma ativa' : 'Conexão instável'}</span><Link href="/notifications" className="relative grid size-10 place-items-center rounded-xl text-[#5b696e] transition hover:bg-[#eeece5]" aria-label="Notificações"><Bell className="size-[18px]" /></Link><div className="hidden h-7 w-px bg-[#e0ddd4] sm:block" /><span className="hidden text-xs font-semibold text-[#778184] sm:inline">Tecnologia mais perto.</span></div>
      </header>
      <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-8 lg:px-10 lg:py-10">{children}</div>
    </main>
    <div className="meeti-grain" />
  </div>;
}

function OnboardingPage() {
  const { data: profile } = useGetMyProfile();
  const { data: categories, isLoading: loadingCats } = useListCategories();
  const save = useSaveMyProfile();
  const client = useQueryClient();
  const [, setLocation] = useLocation();
  useEffect(() => {
    if (profile) setLocation('/dashboard');
  }, [profile, setLocation]);
  const [role, setRole] = useState<'client' | 'technician'>(profile?.role === 'technician' ? 'technician' : 'client');
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [customerType, setCustomerType] = useState<'individual' | 'company'>(profile?.customerType === 'company' ? 'company' : 'individual');
  const [companyName, setCompanyName] = useState(profile?.companyName ?? '');
  const [document, setDocument] = useState(profile?.document ?? '');
  const [bio, setBio] = useState(profile?.professionalBio ?? '');
  const [region, setRegion] = useState(profile?.serviceRegion ?? '');
  const [modalities, setModalities] = useState<string[]>(profile?.modalities ?? []);
  const [categoryIds, setCategoryIds] = useState<number[]>(profile?.categoryIds ?? []);
  const [available, setAvailable] = useState(profile?.available ?? false);
  const toggle = (value: string) => setModalities(old => old.includes(value) ? old.filter(v => v !== value) : [...old, value]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (role === 'technician' && !categoryIds.length) return;
    const body: ProfileInput = {
      role, fullName, phone, customerType: role === 'client' ? customerType : null,
      companyName: role === 'client' && customerType === 'company' ? companyName : null,
      document: document || null, professionalBio: role === 'technician' ? bio : null,
      serviceRegion: region || null, modalities: modalities as ProfileInput['modalities'],
      categoryIds, available: role === 'technician' && available,
    };
    save.mutate({ data: body }, { onSuccess: () => { client.invalidateQueries({ queryKey: getGetMyProfileQueryKey() }); setLocation('/dashboard'); } });
  };
  return <div className="min-h-[100dvh] bg-[#e9eee8] px-4 py-9 sm:px-8">
    <div className="mx-auto max-w-3xl"><div className="mb-8 flex items-center justify-between"><Logo /><Link href="/" className="text-sm font-bold text-[#647176]">Voltar ao início</Link></div>
      <div className="surface rounded-[28px] p-6 sm:p-10">
        <p className="mb-2 text-xs font-extrabold uppercase tracking-[.16em] text-[#287260]">Vamos configurar seu espaço</p>
        <h1 className="font-serif text-3xl font-extrabold tracking-[-1.2px]">Conte um pouco sobre você.</h1>
        <p className="mt-2 text-sm text-[#68747b]">Essas informações ajudam a MEETI a conectar pessoas e suporte com mais clareza.</p>
        <form onSubmit={submit} className="mt-8 space-y-6">
          <div><label className="mb-2 block text-sm font-bold">Como você vai usar a MEETI?</label><div className="grid gap-3 sm:grid-cols-2">
            {([['client', 'Preciso de suporte', 'Abrir solicitações e comparar propostas'], ['technician', 'Sou profissional de TI', 'Encontrar oportunidades e enviar propostas']] as const).map(([key, label, helper]) => <button type="button" key={key} onClick={() => setRole(key)} className={`rounded-2xl border p-4 text-left transition ${role === key ? 'border-[#287260] bg-[#eaf2ec]' : 'border-[#dedbd2] bg-[#fffdf8] hover:border-[#9ebbb0]'}`}><span className="block text-sm font-extrabold">{label}</span><span className="mt-1 block text-xs text-[#68747b]">{helper}</span></button>)}
          </div></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome completo" required><input className="field" required minLength={2} value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Seu nome" /></Field>
            <Field label="Telefone" required><input className="field" required value={phone} onChange={e => setPhone(e.target.value)} placeholder="(11) 99999-0000" /></Field>
          </div>
          {role === 'client' ? <div className="space-y-4">
            <Field label="Tipo de cliente"><select className="field" value={customerType} onChange={e => setCustomerType(e.target.value as typeof customerType)}><option value="individual">Pessoa física</option><option value="company">Empresa</option></select></Field>
            {customerType === 'company' && <Field label="Nome da empresa"><input className="field" value={companyName} onChange={e => setCompanyName(e.target.value)} placeholder="Razão ou nome fantasia" /></Field>}
            <fieldset><legend className="mb-2 text-sm font-bold">Áreas de suporte de interesse</legend>{loadingCats ? <Skeleton className="h-14" /> : <div className="flex flex-wrap gap-2">{(categories ?? []).map(category => <button type="button" key={category.id} onClick={() => setCategoryIds(ids => ids.includes(category.id) ? ids.filter(id => id !== category.id) : [...ids, category.id])} className={`rounded-full border px-3.5 py-2 text-xs font-bold ${categoryIds.includes(category.id) ? 'border-[#287260] bg-[#eaf2ec] text-[#23695b]' : 'border-[#dedbd2] bg-[#fffdf8]'}`}>{category.name}</button>)}</div>}</fieldset>
          </div> : <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Região de atendimento"><input className="field" value={region} onChange={e => setRegion(e.target.value)} placeholder="Ex.: Campinas e região" /></Field>
            <Field label="Documento"><input className="field" value={document} onChange={e => setDocument(e.target.value)} placeholder="CPF ou CNPJ" /></Field>
            <div className="sm:col-span-2"><Field label="Apresentação profissional"><textarea className="field min-h-24 resize-y" maxLength={2000} value={bio} onChange={e => setBio(e.target.value)} placeholder="Conte sobre sua experiência e como você trabalha." /></Field></div>
            <fieldset className="sm:col-span-2"><legend className="mb-2 text-sm font-bold">Formatos de atendimento</legend><div className="flex flex-wrap gap-2">{(['remote', 'onsite'] as const).map(value => <button type="button" key={value} onClick={() => toggle(value)} className={`rounded-full border px-4 py-2 text-xs font-bold ${modalities.includes(value) ? 'border-[#287260] bg-[#eaf2ec] text-[#23695b]' : 'border-[#dedbd2] bg-[#fffdf8]'}`}>{modalityName[value]}</button>)}</div></fieldset>
            <fieldset className="sm:col-span-2"><legend className="mb-2 text-sm font-bold">Especialidades</legend>{loadingCats ? <Skeleton className="h-14" /> : <div className="flex flex-wrap gap-2">{(categories ?? []).map(category => <button type="button" key={category.id} onClick={() => setCategoryIds(ids => ids.includes(category.id) ? ids.filter(id => id !== category.id) : [...ids, category.id])} className={`rounded-full border px-3.5 py-2 text-xs font-bold ${categoryIds.includes(category.id) ? 'border-[#287260] bg-[#eaf2ec] text-[#23695b]' : 'border-[#dedbd2] bg-[#fffdf8]'}`}>{category.name}</button>)}</div>}</fieldset>
            <label className="sm:col-span-2 flex items-center gap-3 rounded-xl border border-[#dedbd2] bg-[#fffdf8] p-3.5"><input type="checkbox" checked={available} onChange={e => setAvailable(e.target.checked)} className="size-4 accent-[#23695b]" /><span><span className="block text-sm font-bold">Estou disponível para receber chamados</span><span className="mt-0.5 block text-xs text-[#68747b]">Você pode alterar essa preferência depois.</span></span></label>
          </div>}
          {save.isError && <p role="alert" className="text-sm font-semibold text-[#a54337]">Não foi possível salvar seu perfil. Revise os campos e tente novamente.</p>}
          <div className="flex justify-end border-t border-[#e8e2d8] pt-5"><Button type="submit" disabled={save.isPending || !categoryIds.length}>{save.isPending ? 'Salvando…' : 'Salvar e continuar'} <ArrowRight className="size-4" /></Button></div>
        </form>
      </div>
    </div>
  </div>;
}

function Field({ label, children, required = false }: { label: string; children: ReactNode; required?: boolean }) {
  return <label className="block"><span className="mb-1.5 block text-xs font-bold text-[#46565b]">{label}{required && <span className="text-[#b6433d]"> *</span>}</span>{children}</label>;
}

function DashboardPage() {
  const { data: profile, isError: profileError, isLoading: profileLoading } = useGetMyProfile();
  const { data: summary, isLoading, isError, refetch } = useGetDashboard();
  const { data: tickets } = useListTickets();
  const { data: available } = useListAvailableTickets({ query: { enabled: profile?.role === 'technician', queryKey: getListAvailableTicketsQueryKey() } });
  if (profileError) return <Redirect to="/onboarding" />;
  if (profileLoading || isLoading) return <><PageTitle title="Visão geral" description="Seu espaço MEETI, com tudo em movimento." /><LoadingPanel /></>;
  if (isError || !summary) return <><PageTitle title="Visão geral" /><ErrorPanel retry={() => refetch()} /></>;
  if (!profile?.fullName) return <EmptyPanel title="Seu perfil está quase pronto" detail="Complete algumas informações para acessar seu espaço MEETI." action={<LinkButton href="/onboarding">Completar perfil</LinkButton>} />;
  const cards = profile.role === 'technician'
    ? [{ label: 'Chamados disponíveis', value: summary.openTickets, icon: Search }, { label: 'Propostas pendentes', value: summary.pendingProposals, icon: FileText }, { label: 'Atendimentos ativos', value: summary.activeServices, icon: Activity }, { label: 'Serviços concluídos', value: summary.completedServices, icon: CheckCircle2 }]
    : [{ label: 'Chamados abertos', value: summary.openTickets, icon: Ticket }, { label: 'Aguardando sua escolha', value: summary.waitingForChoice, icon: SlidersHorizontal }, { label: 'Atendimentos ativos', value: summary.activeServices, icon: Activity }, { label: 'Novas propostas', value: summary.newProposals, icon: FileText }];
  return <>
    <PageTitle eyebrow={profile.role === 'technician' ? 'Painel profissional' : 'Seu painel'} title={`Olá, ${profile.fullName.split(' ')[0]}.`} description={profile.role === 'technician' ? 'Confira novas oportunidades e acompanhe seus atendimentos.' : 'Acompanhe solicitações, propostas e serviços em um só lugar.'} action={profile.role === 'client' ? <LinkButton href="/tickets/new"><Plus className="size-4" /> Novo chamado</LinkButton> : <LinkButton href="/available">Explorar chamados <ArrowRight className="size-4" /></LinkButton>} />
    <div className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map((card, i) => { const Icon = card.icon; return <div key={card.label} className={`surface rounded-2xl p-5 rise-in delay-${i + 1}`}><div className="flex items-center justify-between"><span className="text-xs font-semibold text-[#718084]">{card.label}</span><Icon className="size-4 text-[#287260]" /></div><p className="mt-4 font-serif text-[34px] font-extrabold tracking-[-1px]">{card.value}</p><div className="mt-3 h-1 overflow-hidden rounded-full bg-[#ece9e1]"><div className="flow-line h-full rounded-full" style={{ width: `${Math.min(100, card.value * 14 + 8)}%` }} /></div></div>; })}</div>
    <div className="grid gap-5 xl:grid-cols-[1.35fr_.65fr]">
      <section className="surface rounded-2xl p-5 sm:p-6"><div className="mb-5 flex items-center justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#287260]">Em andamento</p><h2 className="mt-1 font-serif text-xl font-extrabold">Chamados recentes</h2></div><Link href={profile.role === 'technician' ? '/available' : '/tickets'} className="text-xs font-extrabold text-[#287260]">Ver todos <ArrowRight className="ml-1 inline size-3" /></Link></div>
        {(tickets ?? []).slice(0, 4).length ? <div className="divide-y divide-[#ece8df]">{(tickets ?? []).slice(0, 4).map(ticket => <TicketRow key={ticket.id} ticket={ticket} />)}</div> : <EmptyPanel title="Sua próxima etapa começa aqui" detail={profile.role === 'technician' ? 'Confira chamados disponíveis que combinam com suas especialidades.' : 'Abra um chamado para receber propostas de profissionais.'} action={profile.role === 'technician' ? <LinkButton variant="outline" href="/available">Ver oportunidades</LinkButton> : <LinkButton variant="outline" href="/tickets/new">Abrir meu primeiro chamado</LinkButton>} />}
      </section>
      <section className="rounded-2xl bg-[#e8eee8] p-5 sm:p-6"><p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#287260]">Próximo passo</p><h2 className="mt-1 font-serif text-xl font-extrabold">{profile.role === 'technician' ? 'Oportunidades para você' : 'Um bom suporte começa com contexto'}</h2><p className="mt-3 text-sm leading-6 text-[#68747b]">{profile.role === 'technician' ? `${available?.length ?? 0} chamados disponíveis para conhecer agora.` : 'Descreva o cenário, escolha a urgência e indique como prefere receber atendimento.'}</p><Link href={profile.role === 'technician' ? '/available' : '/tickets/new'} className="mt-6 inline-flex items-center gap-2 text-sm font-extrabold text-[#23695b]">{profile.role === 'technician' ? 'Explorar chamados' : 'Criar solicitação'} <ArrowRight className="size-4" /></Link><div className="mt-7 flex items-center gap-2 border-t border-[#d7dfd7] pt-4 text-xs text-[#647176]"><ShieldCheck className="size-4 text-[#287260]" /> Propostas transparentes, sem surpresa.</div></section>
    </div>
  </>;
}

function TicketRow({ ticket }: { ticket: TicketRecord }) {
  return <Link href={`/tickets/${ticket.id}`} className="group flex flex-col gap-3 py-4 transition sm:flex-row sm:items-center sm:justify-between">
    <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="truncate text-sm font-extrabold group-hover:text-[#23695b]">{ticket.title}</p><StatusPill status={ticket.status} /></div><p className="mt-1 text-xs text-[#768084]">{ticket.categoryName} <span className="mx-1.5">·</span>{date(ticket.createdAt)} <span className="mx-1.5">·</span>{ticket.proposalCount} {ticket.proposalCount === 1 ? 'proposta' : 'propostas'}</p></div>
    <ArrowRight className="size-4 shrink-0 text-[#9ba39f] transition group-hover:translate-x-1 group-hover:text-[#23695b]" />
  </Link>;
}

function TicketsPage() {
  const { data: profile } = useGetMyProfile();
  const [filter, setFilter] = useState('all');
  const params = useMemo(() => filter === 'all' ? undefined : { status: filter }, [filter]);
  const { data: tickets, isLoading, isError, refetch } = useListTickets(params);
  return <>
    <PageTitle eyebrow="Solicitações" title={profile?.role === 'technician' ? 'Chamados acompanhados' : 'Meus chamados'} description="Veja o andamento de cada solicitação e acesse as propostas recebidas." action={profile?.role === 'client' ? <Link href="/tickets/new"><Button><Plus className="size-4" /> Novo chamado</Button></Link> : undefined} />
    <div className="mb-5 flex flex-wrap gap-2">{[['all', 'Todos'], ['open', 'Abertos'], ['awaiting_choice', 'Aguardando escolha'], ['in_service', 'Em atendimento'], ['completed', 'Concluídos']].map(([key, label]) => <button key={key} onClick={() => setFilter(key)} className={`rounded-full border px-3.5 py-2 text-xs font-bold transition ${filter === key ? 'border-[#287260] bg-[#e8f0eb] text-[#23695b]' : 'border-[#dedbd2] bg-[#fffdf8] text-[#657176] hover:border-[#9ebbb0]'}`}>{label}</button>)}</div>
    {isLoading ? <LoadingPanel /> : isError ? <ErrorPanel retry={() => refetch()} /> : tickets?.length ? <div className="surface divide-y divide-[#ece8df] rounded-2xl px-5 sm:px-7">{tickets.map(ticket => <TicketRow key={ticket.id} ticket={ticket} />)}</div> : <EmptyPanel title="Nenhum chamado por aqui" detail={filter === 'all' ? 'Quando uma solicitação for criada, você poderá acompanhar o andamento neste espaço.' : 'Não há chamados com este status no momento.'} action={profile?.role === 'client' && filter === 'all' ? <LinkButton href="/tickets/new">Abrir chamado</LinkButton> : undefined} />}
  </>;
}

function TicketCreatePage() {
  const { data: categories, isLoading: catsLoading } = useListCategories();
  const create = useCreateTicket();
  const cache = useQueryClient();
  const [, setLocation] = useLocation();
  const [categoryId, setCategoryId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [urgency, setUrgency] = useState<TicketInput['urgency']>('medium');
  const [modality, setModality] = useState<TicketInput['modality']>('remote');
  const [unit, setUnit] = useState('');
  const [address, setAddress] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const body: TicketInput = { categoryId: Number(categoryId), title, description, urgency, modality, companyUnit: unit || null, serviceAddress: modality === 'onsite' ? address || null : null };
    create.mutate({ data: body }, { onSuccess: ticket => { cache.invalidateQueries({ queryKey: getListTicketsQueryKey() }); cache.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); setLocation(`/tickets/${ticket.id}`); } });
  };
  return <>
    <Link href="/tickets" className="mb-6 inline-flex items-center gap-2 text-xs font-bold text-[#68747b] hover:text-[#23695b]"><ArrowLeft className="size-4" /> Voltar aos chamados</Link>
    <PageTitle eyebrow="Nova solicitação" title="O que precisa de atenção?" description="Conte o que está acontecendo. Profissionais compatíveis poderão enviar propostas para você comparar." />
    <form onSubmit={submit} className="surface max-w-3xl space-y-6 rounded-2xl p-5 sm:p-8">
      <Field label="Especialidade" required><select className="field" value={categoryId} onChange={e => setCategoryId(e.target.value)} required disabled={catsLoading}><option value="">{catsLoading ? 'Carregando especialidades…' : 'Selecione uma especialidade'}</option>{(categories ?? []).map(cat => <option value={cat.id} key={cat.id}>{cat.name}</option>)}</select></Field>
      <Field label="Título do chamado" required><input className="field" required minLength={4} maxLength={180} value={title} onChange={e => setTitle(e.target.value)} placeholder="Ex.: Computadores sem acesso à rede" /></Field>
      <Field label="Descreva o problema" required><textarea className="field min-h-36 resize-y" required minLength={10} maxLength={10000} value={description} onChange={e => setDescription(e.target.value)} placeholder="O que você observou? Quando começou? Há alguma mensagem de erro?" /></Field>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Urgência"><select className="field" value={urgency} onChange={e => setUrgency(e.target.value as TicketInput['urgency'])}>{Object.entries(urgencyNames).map(([key, value]) => <option value={key} key={key}>{value}</option>)}</select></Field><Field label="Formato do atendimento"><select className="field" value={modality} onChange={e => setModality(e.target.value as TicketInput['modality'])}><option value="remote">Remoto</option><option value="onsite">Presencial</option></select></Field></div>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Unidade / setor (opcional)"><input className="field" maxLength={180} value={unit} onChange={e => setUnit(e.target.value)} placeholder="Ex.: Unidade Centro, administrativo" /></Field>{modality === 'onsite' && <Field label="Endereço de atendimento (opcional)"><input className="field" maxLength={500} value={address} onChange={e => setAddress(e.target.value)} placeholder="Rua, número, cidade" /></Field>}</div>
      {create.isError && <p role="alert" className="text-sm font-semibold text-[#a54337]">Não foi possível criar o chamado. Confira as informações e tente novamente.</p>}
      <div className="flex flex-col-reverse justify-between gap-3 border-t border-[#e8e2d8] pt-5 sm:flex-row sm:items-center"><p className="text-xs text-[#7b8586]">Você poderá comparar os valores antes de escolher.</p><Button type="submit" disabled={create.isPending || !categoryId}>{create.isPending ? 'Enviando chamado…' : 'Publicar chamado'} <ArrowRight className="size-4" /></Button></div>
    </form>
  </>;
}

function TicketDetailPage() {
  const params = useParams<{ ticketId: string }>();
  const id = Number(params.ticketId);
  const enabled = Number.isFinite(id) && id > 0;
  const { data: ticket, isLoading, isError, refetch } = useGetTicket(id, { query: { enabled, queryKey: getGetTicketQueryKey(id) } });
  const { data: proposals, isLoading: loadingProposals, isError: proposalError, refetch: retryProposals } = useListTicketProposals(id, { query: { enabled, queryKey: getListTicketProposalsQueryKey(id) } });
  const { data: history, isLoading: loadingHistory, isError: historyError, refetch: retryHistory } = useListTicketHistory(id, { query: { enabled, queryKey: getListTicketHistoryQueryKey(id) } });
  const { data: profile } = useGetMyProfile();
  const accept = useAcceptProposal();
  const cancel = useCancelTicket();
  const cache = useQueryClient();
  const [, setLocation] = useLocation();
  if (isLoading) return <LoadingPanel />;
  if (isError || !ticket) return <ErrorPanel retry={() => refetch()} message="Não encontramos este chamado ou você não tem acesso a ele." />;
  const onAccept = (proposal: Proposal) => accept.mutate({ proposalId: proposal.id }, { onSuccess: service => { cache.invalidateQueries({ queryKey: getGetTicketQueryKey(id) }); cache.invalidateQueries({ queryKey: getListTicketProposalsQueryKey(id) }); cache.invalidateQueries({ queryKey: getListTicketHistoryQueryKey(id) }); cache.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); setLocation(`/services/${service.id}`); } });
  const onCancel = () => { if (window.confirm('Deseja cancelar este chamado?')) cancel.mutate({ ticketId: id, data: {} }, { onSuccess: () => { cache.invalidateQueries({ queryKey: getGetTicketQueryKey(id) }); cache.invalidateQueries({ queryKey: getListTicketsQueryKey() }); cache.invalidateQueries({ queryKey: getListTicketHistoryQueryKey(id) }); } }); };
  return <>
    <Link href="/tickets" className="mb-6 inline-flex items-center gap-2 text-xs font-bold text-[#68747b] hover:text-[#23695b]"><ArrowLeft className="size-4" /> Voltar aos chamados</Link>
    <PageTitle eyebrow={`${ticket.categoryName} · Chamado #${ticket.id}`} title={ticket.title} description={`Aberto em ${date(ticket.createdAt)} · ${ticket.proposalCount} ${ticket.proposalCount === 1 ? 'proposta recebida' : 'propostas recebidas'}`} action={<StatusPill status={ticket.status} />} />
    <div className="grid gap-5 xl:grid-cols-[.75fr_1.25fr]">
      <section className="space-y-5">
        <div className="surface rounded-2xl p-5"><h2 className="font-serif text-lg font-extrabold">Detalhes do chamado</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-[#637176]">{ticket.description}</p><div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#ece8df] pt-4"><div><p className="text-[10px] font-bold uppercase tracking-wider text-[#89928f]">Urgência</p><p className="mt-1 text-sm font-bold">{urgencyNames[ticket.urgency]}</p></div><div><p className="text-[10px] font-bold uppercase tracking-wider text-[#89928f]">Formato</p><p className="mt-1 text-sm font-bold">{modalityName[ticket.modality]}</p></div>{ticket.companyUnit && <div><p className="text-[10px] font-bold uppercase tracking-wider text-[#89928f]">Unidade</p><p className="mt-1 text-sm font-bold">{ticket.companyUnit}</p></div>}</div></div>
        <TicketAttachments ticketId={id} canUpload={profile?.role === 'client'} />
        <section className="surface rounded-2xl p-5"><div className="flex items-center justify-between"><h2 className="font-serif text-lg font-extrabold">Histórico do chamado</h2><Clock3 className="size-4 text-[#287260]" /></div>
          {loadingHistory ? <p className="mt-4 text-xs text-[#78827e]">Carregando histórico…</p> : historyError ? <button className="mt-4 text-xs font-bold text-[#9c483d]" onClick={() => retryHistory()}>Não foi possível carregar. Tentar novamente</button> : history?.length ? <ol className="mt-4 space-y-4 border-l border-[#d9e1d9] pl-4">{history.map(item => <li key={item.id} className="relative"><span className="absolute -left-[21px] top-1 size-2.5 rounded-full border-2 border-[#fffdf8] bg-[#32826b]" /><p className="text-xs font-extrabold">{eventNames[item.eventType] ?? 'Atualização do chamado'}</p><p className="mt-1 text-[11px] text-[#7c8785]">{date(item.createdAt)}</p>{item.detail && <p className="mt-1 text-xs leading-5 text-[#667478]">{item.detail}</p>}</li>)}</ol> : <p className="mt-4 text-xs text-[#78827e]">Ainda não há atualizações registradas.</p>}
        </section>
        {profile?.role === 'client' && ['open', 'awaiting_choice'].includes(ticket.status) && <div className="rounded-2xl border border-[#edd7d0] bg-[#fff7f4] p-5"><p className="text-sm font-extrabold text-[#8f4438]">Precisa cancelar?</p><p className="mt-1 text-xs leading-5 text-[#7f6d68]">O chamado poderá ser cancelado enquanto o atendimento não foi iniciado.</p><Button variant="outline" className="mt-4 border-[#e4c5bc] text-[#9c483d]" disabled={cancel.isPending} onClick={onCancel}>{cancel.isPending ? 'Cancelando…' : 'Cancelar chamado'}</Button></div>}
      </section>
      <section className="surface rounded-2xl p-5 sm:p-6"><div className="mb-5 flex items-start justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#287260]">Compare antes de decidir</p><h2 className="mt-1 font-serif text-xl font-extrabold">Propostas recebidas</h2></div><span className="rounded-full bg-[#eff1eb] px-3 py-1.5 text-xs font-bold text-[#637176]">{proposals?.length ?? ticket.proposalCount}</span></div>
        {loadingProposals ? <LoadingPanel /> : proposalError ? <ErrorPanel retry={() => retryProposals()} message="Não foi possível carregar as propostas deste chamado." /> : proposals?.length ? <div className="space-y-3">{proposals.map(proposal => <ProposalCard key={proposal.id} proposal={proposal} canAccept={profile?.role === 'client' && ['open', 'awaiting_choice'].includes(ticket.status) && proposal.status === 'pending'} busy={accept.isPending} onAccept={() => onAccept(proposal)} />)}</div> : <EmptyPanel title="As propostas estão a caminho" detail="Quando profissionais compatíveis responderem, os valores e condições aparecerão aqui para você comparar." />}
      </section>
    </div>
    {accept.isError && <p role="alert" className="mt-4 text-sm font-semibold text-[#a54337]">Não foi possível aceitar a proposta. Atualize a página e tente novamente.</p>}
  </>;
}

function TicketAttachments({ ticketId, canUpload }: { ticketId: number; canUpload: boolean }) {
  const { data: files, isLoading, isError, refetch } = useListTicketAttachments(ticketId);
  const requestUrl = useRequestUploadUrl();
  const attach = useAddTicketAttachment();
  const cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const upload = async (file?: File) => {
    if (!file) return;
    setError('');
    if (file.size > 5 * 1024 * 1024) {
      setError('Cada arquivo pode ter no máximo 5 MB.');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type)) {
      setError('Use uma imagem JPG, PNG, WebP ou um PDF.');
      return;
    }
    setBusy(true);
    try {
      const prepared = await requestUrl.mutateAsync({
        data: { name: file.name, size: file.size, contentType: file.type as 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf' },
      });
      const putResult = await fetch(prepared.uploadURL, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!putResult.ok) throw new Error('O armazenamento recusou o arquivo.');
      await attach.mutateAsync({
        ticketId,
        data: {
          objectPath: prepared.objectPath,
          originalName: file.name,
          contentType: file.type as 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf',
          sizeBytes: file.size,
        },
      });
      await cache.invalidateQueries({ queryKey: getListTicketAttachmentsQueryKey(ticketId) });
    } catch {
      setError('Não foi possível anexar o arquivo. Tente novamente.');
    } finally {
      setBusy(false);
    }
  };

  return <section className="surface rounded-2xl p-5">
    <div className="flex items-center justify-between gap-3"><div><h2 className="font-serif text-lg font-extrabold">Arquivos do chamado</h2><p className="mt-1 text-xs text-[#778184]">Imagens e PDFs privados, visíveis apenas para quem participa do atendimento.</p></div><FileText className="size-5 shrink-0 text-[#287260]" /></div>
    {isLoading ? <p className="mt-4 text-xs text-[#78827e]">Carregando arquivos…</p> : isError ? <button className="mt-4 text-xs font-bold text-[#9c483d]" onClick={() => refetch()}>Não foi possível carregar. Tentar novamente</button> : files?.length ? <ul className="mt-4 space-y-2">{files.map(file => {
      const path = file.objectPath.replace(/^\/objects\//, '').split('/').map(encodeURIComponent).join('/');
      return <li key={file.id} className="flex items-center justify-between gap-3 rounded-xl bg-[#f2f1ea] px-3 py-2.5"><span className="min-w-0 truncate text-xs font-semibold text-[#48595d]">{file.originalName}<span className="ml-2 text-[10px] font-normal text-[#8b9390]">{(file.sizeBytes / 1024).toFixed(0)} KB</span></span><a className="shrink-0 text-xs font-extrabold text-[#23695b] hover:underline" href={`/api/storage/objects/${path}`} target="_blank" rel="noreferrer">Abrir</a></li>;
    })}</ul> : <p className="mt-4 text-xs text-[#78827e]">Nenhum arquivo anexado.</p>}
    {canUpload && <label className="mt-4 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#b8c6bd] bg-[#f6f6ef] px-3 py-3 text-xs font-bold text-[#23695b] hover:bg-[#edf2eb]">
      <Plus className="size-4" />{busy ? 'Enviando arquivo…' : 'Anexar imagem ou PDF'}
      <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy} onChange={event => { void upload(event.target.files?.[0]); event.currentTarget.value = ''; }} />
    </label>}
    {error && <p role="alert" className="mt-3 text-xs font-semibold text-[#a54337]">{error}</p>}
  </section>;
}

function ProposalCard({ proposal, canAccept, busy, onAccept }: { proposal: Proposal; canAccept: boolean; busy: boolean; onAccept: () => void }) {
  return <article className="rounded-2xl border border-[#e7e3d9] bg-[#fffdf8] p-4 sm:p-5">
    <div className="flex flex-col justify-between gap-4 sm:flex-row">
      <div className="flex items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#e8eee8] text-sm font-extrabold text-[#23695b]">{proposal.technicianName.split(/\s+/).slice(0, 2).map(n => n[0]).join('')}</span><div><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-extrabold">{proposal.technicianName}</h3><StatusPill status={proposal.status} /></div><p className="mt-1 text-xs text-[#68747b]">{proposal.professionalBio || 'Profissional de suporte técnico'}</p><div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#758084]"><span className="inline-flex items-center gap-1"><Clock3 className="size-3" /> Chegada: {proposal.arrivalEstimate}</span><span>{modalityName[proposal.modality]}</span>{proposal.durationEstimate && <span>Duração: {proposal.durationEstimate}</span>}</div></div></div>
      <div className="sm:text-right"><p className="font-serif text-2xl font-extrabold tracking-tight">{money(proposal.amountCents)}</p>{proposal.additionalCostsCents > 0 && <p className="mt-1 text-[11px] text-[#778184]">+ {money(proposal.additionalCostsCents)} em custos adicionais</p>}</div>
    </div>
    <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-[#5f6c71]">{proposal.description}</p>
    {proposal.conditions && <p className="mt-3 rounded-xl bg-[#f4f1e9] px-3 py-2 text-xs leading-5 text-[#69767b]"><strong className="text-[#43535a]">Condições:</strong> {proposal.conditions}</p>}
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#ece8df] pt-3">
      <div className="flex flex-wrap gap-2">{proposal.specialties.map(s => <span key={s} className="rounded-full bg-[#eff2ec] px-2.5 py-1 text-[10px] font-bold text-[#63756d]">{s}</span>)}{proposal.ratingAverage !== null && <span className="inline-flex items-center gap-1 text-xs font-bold text-[#88672e]"><Star className="size-3 fill-[#e6b96e]" />{proposal.ratingAverage}</span>}{proposal.completedServices > 0 && <span className="text-[11px] text-[#78827e]">{proposal.completedServices} serviços realizados</span>}</div>
      {canAccept && <Button disabled={busy} onClick={onAccept}>{busy ? 'Confirmando…' : 'Escolher profissional'} <ArrowRight className="size-4" /></Button>}
    </div>
  </article>;
}

function AvailableTicketsPage() {
  const { data: tickets, isLoading, isError, refetch } = useListAvailableTickets();
  const [search, setSearch] = useState('');
  const filtered = (tickets ?? []).filter(ticket => `${ticket.title} ${ticket.description} ${ticket.categoryName}`.toLowerCase().includes(search.toLowerCase()));
  return <>
    <PageTitle eyebrow="Oportunidades" title="Chamados disponíveis" description="Encontre solicitações que combinam com suas especialidades e envie uma proposta objetiva." />
    <label className="mb-5 flex max-w-xl items-center gap-2 rounded-xl border border-[#dedbd2] bg-[#fffdf8] px-3.5"><Search className="size-4 text-[#7b8586]" /><input aria-label="Buscar chamados" className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#9aa19d]" placeholder="Buscar por assunto ou especialidade" value={search} onChange={e => setSearch(e.target.value)} /><SlidersHorizontal className="size-4 text-[#8b9691]" /></label>
    {isLoading ? <LoadingPanel /> : isError ? <ErrorPanel retry={() => refetch()} /> : filtered.length ? <div className="grid gap-4 lg:grid-cols-2">{filtered.map((ticket, i) => <AvailableTicketCard key={ticket.id} ticket={ticket} index={i} />)}</div> : <EmptyPanel title={search ? 'Nenhum resultado para esta busca' : 'Novos chamados em breve'} detail={search ? 'Tente buscar por outro termo ou especialidade.' : 'Quando surgirem solicitações compatíveis, elas estarão disponíveis aqui.'} action={search ? <Button variant="outline" onClick={() => setSearch('')}>Limpar busca</Button> : undefined} />}
  </>;
}

function AvailableTicketCard({ ticket, index }: { ticket: TicketRecord; index: number }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [arrival, setArrival] = useState('');
  const [duration, setDuration] = useState('');
  const [extra, setExtra] = useState('0');
  const create = useCreateProposal();
  const cache = useQueryClient();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate({ ticketId: ticket.id, data: {
      amountCents: Math.round(Number(amount.replace(',', '.')) * 100), description,
      modality: ticket.modality, arrivalEstimate: arrival, durationEstimate: duration || null,
      additionalCostsCents: Math.round(Number(extra.replace(',', '.')) * 100),
      } }, { onSuccess: () => { cache.invalidateQueries({ queryKey: getListAvailableTicketsQueryKey() }); cache.invalidateQueries({ queryKey: getListMyProposalsQueryKey() }); cache.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); cache.invalidateQueries({ queryKey: getListTicketHistoryQueryKey(ticket.id) }); setOpen(false); } });
  };
  return <article className={`surface rounded-2xl p-5 rise-in ${index % 2 ? 'delay-1' : ''}`}>
    <div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#287260]">{ticket.categoryName}</p><h2 className="mt-1 font-serif text-lg font-extrabold">{ticket.title}</h2></div><StatusPill status={ticket.status} /></div>
    <p className="mt-3 line-clamp-3 text-sm leading-6 text-[#68747b]">{ticket.description}</p>
    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[11px] font-semibold text-[#728084]"><span className="inline-flex items-center gap-1"><CircleAlert className="size-3.5" /> Urgência {urgencyNames[ticket.urgency].toLowerCase()}</span><span>{modalityName[ticket.modality]}</span>{ticket.companyUnit && <span>{ticket.companyUnit}</span>}<span>{date(ticket.createdAt)}</span></div>
    {!open ? <div className="mt-5 flex items-center justify-between border-t border-[#ece8df] pt-4"><span className="text-xs text-[#7b8586]">Chamado #{ticket.id}</span><Button onClick={() => setOpen(true)}>Enviar proposta <ArrowRight className="size-4" /></Button></div> :
      <form onSubmit={submit} className="mt-5 space-y-3 border-t border-[#ece8df] pt-4">
        <div className="grid gap-3 sm:grid-cols-2"><Field label="Valor do serviço (R$)" required><input className="field" required type="number" min="0.01" step=".01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0,00" /></Field><Field label="Previsão para início" required><input className="field" required minLength={2} value={arrival} onChange={e => setArrival(e.target.value)} placeholder="Ex.: Amanhã, às 14h" /></Field></div>
        <Field label="Como você pretende resolver?" required><textarea className="field min-h-24 resize-y" required minLength={10} maxLength={5000} value={description} onChange={e => setDescription(e.target.value)} placeholder="Descreva seu diagnóstico inicial e o que está incluído." /></Field>
        <div className="grid gap-3 sm:grid-cols-2"><Field label="Duração estimada"><input className="field" value={duration} onChange={e => setDuration(e.target.value)} placeholder="Ex.: Cerca de 2 horas" /></Field><Field label="Custos adicionais (R$)"><input className="field" type="number" min="0" step=".01" value={extra} onChange={e => setExtra(e.target.value)} /></Field></div>
        {create.isError && <p role="alert" className="text-xs font-semibold text-[#a54337]">Não foi possível enviar a proposta.</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="quiet" onClick={() => setOpen(false)}>Cancelar</Button><Button type="submit" disabled={create.isPending}>{create.isPending ? 'Enviando…' : 'Enviar proposta'}</Button></div>
      </form>}
  </article>;
}

function MyProposalsPage() {
  const { data: proposals, isLoading, isError, refetch } = useListMyProposals();
  const [editing, setEditing] = useState<Proposal | null>(null);
  return <>
    <PageTitle eyebrow="Atuação profissional" title="Minhas propostas" description="Acompanhe o retorno dos clientes e mantenha suas condições atualizadas." action={<LinkButton href="/available" variant="outline">Buscar chamados <Search className="size-4" /></LinkButton>} />
    {isLoading ? <LoadingPanel /> : isError ? <ErrorPanel retry={() => refetch()} /> : proposals?.length ? <div className="space-y-3">{proposals.map(p => <MyProposalCard key={p.id} proposal={p} onEdit={() => setEditing(p)} />)}</div> : <EmptyPanel title="Nenhuma proposta enviada" detail="Chamados que combinam com suas especialidades podem ser encontrados na área de oportunidades." action={<LinkButton href="/available">Explorar chamados</LinkButton>} />}
    {editing && <EditProposalDialog proposal={editing} onClose={() => setEditing(null)} />}
  </>;
}

function MyProposalCard({ proposal, onEdit }: { proposal: Proposal; onEdit: () => void }) {
  return <article className="surface flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="font-serif text-lg font-extrabold">Chamado #{proposal.ticketId}</h2><StatusPill status={proposal.status} /></div><p className="mt-1 text-xs text-[#738084]">{date(proposal.createdAt)} · {modalityName[proposal.modality]}</p><p className="mt-3 line-clamp-2 max-w-2xl text-sm text-[#68747b]">{proposal.description}</p></div><div className="flex items-center justify-between gap-4 sm:justify-end"><p className="font-serif text-xl font-extrabold">{money(proposal.amountCents)}</p>{proposal.status === 'pending' && <Button variant="outline" onClick={onEdit}>Editar proposta</Button>}</div></article>;
}

function EditProposalDialog({ proposal, onClose }: { proposal: Proposal; onClose: () => void }) {
  const update = useUpdateProposal();
  const cache = useQueryClient();
  const [amount, setAmount] = useState((proposal.amountCents / 100).toFixed(2));
  const [description, setDescription] = useState(proposal.description);
  const [arrival, setArrival] = useState(proposal.arrivalEstimate);
  const [withdraw, setWithdraw] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    update.mutate({ proposalId: proposal.id, data: withdraw ? { withdraw: true } : { amountCents: Math.round(Number(amount) * 100), description, arrivalEstimate: arrival } }, { onSuccess: () => { cache.invalidateQueries({ queryKey: getListMyProposalsQueryKey() }); cache.invalidateQueries({ queryKey: getListTicketProposalsQueryKey(proposal.ticketId) }); onClose(); } });
  };
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#18282b]/45 p-4" role="dialog" aria-modal="true" aria-labelledby="edit-proposal-title"><form onSubmit={submit} className="w-full max-w-lg rounded-3xl border border-[#dedbd2] bg-[#fffdf8] p-6 shadow-2xl sm:p-8">
    <div className="flex items-start justify-between"><div><p className="text-[10px] font-bold uppercase tracking-wider text-[#287260]">Chamado #{proposal.ticketId}</p><h2 id="edit-proposal-title" className="mt-1 font-serif text-2xl font-extrabold">Editar proposta</h2></div><button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-2 hover:bg-[#f0eee7]"><X className="size-4" /></button></div>
    <div className="mt-6 space-y-4"><Field label="Valor do serviço (R$)"><input className="field" required type="number" min=".01" step=".01" value={amount} onChange={e => setAmount(e.target.value)} /></Field><Field label="Previsão para início"><input className="field" required value={arrival} onChange={e => setArrival(e.target.value)} /></Field><Field label="Descrição"><textarea className="field min-h-28" required minLength={10} value={description} onChange={e => setDescription(e.target.value)} /></Field><label className="flex items-center gap-2 text-sm font-semibold text-[#9c483d]"><input type="checkbox" checked={withdraw} onChange={e => setWithdraw(e.target.checked)} /> Retirar esta proposta</label></div>
    {update.isError && <p role="alert" className="mt-3 text-xs font-semibold text-[#a54337]">Não foi possível atualizar sua proposta.</p>}
    <div className="mt-6 flex justify-end gap-2"><Button variant="quiet" type="button" onClick={onClose}>Voltar</Button><Button type="submit" disabled={update.isPending}>{update.isPending ? 'Salvando…' : withdraw ? 'Confirmar retirada' : 'Salvar alterações'}</Button></div>
  </form></div>;
}

function ServicePage() {
  const params = useParams<{ serviceId: string }>();
  const id = Number(params.serviceId);
  const enabled = Number.isFinite(id) && id > 0;
  const { data: service, isLoading, isError, refetch } = useGetService(id, { query: { enabled, queryKey: getGetServiceQueryKey(id) } });
  const { data: profile } = useGetMyProfile();
  const start = useStartService();
  const complete = useCompleteService();
  const review = useReviewService();
  const cache = useQueryClient();
  const [showComplete, setShowComplete] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [procedures, setProcedures] = useState('');
  const [solution, setSolution] = useState('');
  const [finalNotes, setFinalNotes] = useState('');
  const invalidate = () => { cache.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); cache.invalidateQueries({ queryKey: getListTicketsQueryKey() }); cache.invalidateQueries({ queryKey: getGetServiceQueryKey(id) }); if (service) cache.invalidateQueries({ queryKey: getListTicketHistoryQueryKey(service.ticketId) }); };
  const submitCompletion = (e: FormEvent) => { e.preventDefault(); const data: ServiceCompletionInput = { diagnosis, procedures, solution, finalNotes: finalNotes || null }; complete.mutate({ serviceId: id, data }, { onSuccess: () => { invalidate(); setShowComplete(false); setShowReview(true); } }); };
  const submitReview = (e: FormEvent) => { e.preventDefault(); review.mutate({ serviceId: id, data: { rating, comment: comment || null } }, { onSuccess: () => { invalidate(); setShowReview(false); } }); };
  if (!enabled) return <ErrorPanel message="O identificador deste atendimento não é válido." />;
  if (isLoading) return <LoadingPanel />;
  if (isError || !service) return <ErrorPanel retry={() => refetch()} message="Não encontramos este atendimento ou você não tem acesso a ele." />;
  return <>
    <Link href="/dashboard" className="mb-6 inline-flex items-center gap-2 text-xs font-bold text-[#68747b] hover:text-[#23695b]"><ArrowLeft className="size-4" /> Voltar ao painel</Link>
    <PageTitle eyebrow={`Atendimento #${id}`} title="Acompanhe este serviço" description="Registre o início, documente a resolução e conclua o atendimento por aqui." />
    <div className="grid gap-5 xl:grid-cols-[1fr_.65fr]">
      <section className="surface rounded-2xl p-6"><div className="flex items-start gap-4"><span className="grid size-12 place-items-center rounded-2xl bg-[#e6efe9] text-[#287260]"><Activity className="size-6" /></span><div><p className="text-[10px] font-extrabold uppercase tracking-[.15em] text-[#287260]">Fluxo do atendimento · chamado #{service.ticketId}</p><h2 className="mt-1 font-serif text-xl font-extrabold">{statusNames[service.status] ?? service.status}</h2><p className="mt-2 max-w-xl text-sm leading-6 text-[#68747b]">Valor acordado: <strong>{money(service.amountCents)}</strong></p></div></div>
        <div className="my-7 grid grid-cols-3 gap-2"><div className={`rounded-xl p-3 ${service.status !== 'cancelled' ? 'bg-[#e9f0eb]' : 'bg-[#f3f0e7]'}`}><span className="text-[10px] font-bold uppercase text-[#287260]">Etapa 1</span><p className="mt-1 text-xs font-bold">Proposta aceita</p></div><div className={`rounded-xl p-3 ${['in_service', 'completed'].includes(service.status) ? 'bg-[#e9f0eb]' : 'bg-[#f3f0e7]'}`}><span className="text-[10px] font-bold uppercase text-[#9b6a1e]">Etapa 2</span><p className="mt-1 text-xs font-bold">Em atendimento</p></div><div className={`rounded-xl p-3 ${service.status === 'completed' ? 'bg-[#e9f0eb]' : 'bg-[#f3f0e7]'}`}><span className="text-[10px] font-bold uppercase text-[#9b6a1e]">Etapa 3</span><p className="mt-1 text-xs font-bold">Concluído</p></div></div>
        {service.status === 'completed' && <div className="mb-5 space-y-3 rounded-xl bg-[#f4f2eb] p-4 text-sm"><p><strong>Diagnóstico:</strong> {service.diagnosis}</p><p><strong>Procedimentos:</strong> {service.procedures}</p><p><strong>Solução:</strong> {service.solution}</p>{service.finalNotes && <p><strong>Observações:</strong> {service.finalNotes}</p>}</div>}
        <div className="flex flex-wrap gap-3 border-t border-[#ece8df] pt-5">{profile?.role === 'technician' && service.status === 'accepted' && <Button disabled={start.isPending} onClick={() => start.mutate({ serviceId: id }, { onSuccess: invalidate })}>{start.isPending ? 'Iniciando…' : 'Iniciar atendimento'} <ArrowRight className="size-4" /></Button>}{profile?.role === 'technician' && service.status === 'in_service' && <Button variant="outline" onClick={() => setShowComplete(true)}>Registrar conclusão</Button>}{profile?.role === 'client' && service.status === 'completed' && <Button variant="quiet" onClick={() => setShowReview(true)}><Star className="size-4" /> Avaliar serviço</Button>}</div>
        {(start.isError || complete.isError || review.isError) && <p role="alert" className="mt-4 text-sm font-semibold text-[#a54337]">A API não confirmou esta ação. Confira se o atendimento permite essa atualização e tente novamente.</p>}
      </section>
      <aside className="rounded-2xl bg-[#e8eee8] p-5"><div className="flex size-10 items-center justify-center rounded-xl bg-[#fffdf8] text-[#287260]"><CircleHelp className="size-5" /></div><h3 className="mt-4 font-serif text-lg font-extrabold">Registre cada etapa</h3><p className="mt-2 text-sm leading-6 text-[#68747b]">A conclusão do serviço pede diagnóstico, procedimentos realizados e solução encontrada. Essas informações dão contexto ao histórico do atendimento.</p></aside>
    </div>
    {showComplete && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#18282b]/45 p-4"><form onSubmit={submitCompletion} className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-3xl bg-[#fffdf8] p-6 shadow-2xl sm:p-8"><div className="flex justify-between"><h2 className="font-serif text-2xl font-extrabold">Concluir atendimento</h2><button type="button" onClick={() => setShowComplete(false)} aria-label="Fechar" className="p-1"><X className="size-5" /></button></div><div className="mt-5 space-y-4"><Field label="Diagnóstico" required><textarea className="field min-h-20" required minLength={3} maxLength={4000} value={diagnosis} onChange={e => setDiagnosis(e.target.value)} /></Field><Field label="Procedimentos realizados" required><textarea className="field min-h-24" required minLength={3} maxLength={6000} value={procedures} onChange={e => setProcedures(e.target.value)} /></Field><Field label="Solução encontrada" required><textarea className="field min-h-24" required minLength={3} maxLength={6000} value={solution} onChange={e => setSolution(e.target.value)} /></Field><Field label="Observações finais"><textarea className="field min-h-20" maxLength={3000} value={finalNotes} onChange={e => setFinalNotes(e.target.value)} /></Field></div><div className="mt-5 flex justify-end gap-2"><Button type="button" variant="quiet" onClick={() => setShowComplete(false)}>Cancelar</Button><Button type="submit" disabled={complete.isPending}>{complete.isPending ? 'Salvando…' : 'Concluir serviço'}</Button></div></form></div>}
    {showReview && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#18282b]/45 p-4"><form onSubmit={submitReview} className="w-full max-w-md rounded-3xl bg-[#fffdf8] p-6 shadow-2xl sm:p-8"><div className="flex justify-between"><div><p className="text-[10px] font-bold uppercase tracking-widest text-[#287260]">Sua avaliação</p><h2 className="mt-1 font-serif text-2xl font-extrabold">Como foi o atendimento?</h2></div><button type="button" onClick={() => setShowReview(false)} aria-label="Fechar" className="p-1"><X className="size-5" /></button></div><div className="mt-5 flex gap-2">{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n} estrelas`} className={`rounded-lg p-2 ${rating >= n ? 'text-[#b27c2c]' : 'text-[#c5c5bd]'}`}><Star className={`size-7 ${rating >= n ? 'fill-[#edc17c]' : ''}`} /></button>)}</div><Field label="Comentário (opcional)"><textarea className="field mt-4 min-h-24" maxLength={2000} value={comment} onChange={e => setComment(e.target.value)} /></Field><div className="mt-5 flex justify-end gap-2"><Button variant="quiet" type="button" onClick={() => setShowReview(false)}>Agora não</Button><Button type="submit" disabled={review.isPending}>{review.isPending ? 'Enviando…' : 'Enviar avaliação'}</Button></div></form></div>}
  </>;
}

function NotificationsPage() {
  const { data: notifications, isLoading, isError, refetch } = useListNotifications();
  const mark = useMarkNotificationRead();
  const cache = useQueryClient();
  const onRead = (item: Notification) => { if (!item.readAt) mark.mutate({ notificationId: item.id }, { onSuccess: () => cache.invalidateQueries({ queryKey: getListNotificationsQueryKey() }) }); };
  return <>
    <PageTitle eyebrow="Atualizações" title="Notificações" description="Acompanhe novidades sobre chamados, propostas e serviços." />
    {isLoading ? <LoadingPanel /> : isError ? <ErrorPanel retry={() => refetch()} /> : notifications?.length ? <div className="surface divide-y divide-[#ece8df] rounded-2xl px-5 sm:px-7">{notifications.map(item => <article key={item.id} className={`flex gap-4 py-5 ${!item.readAt ? '' : 'opacity-65'}`}><span className={`mt-1 grid size-10 shrink-0 place-items-center rounded-xl ${item.readAt ? 'bg-[#f0eee7] text-[#7d8887]' : 'bg-[#e5eee8] text-[#287260]'}`}><Bell className="size-4" /></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-extrabold">{item.title}</h2>{!item.readAt && <span className="size-1.5 rounded-full bg-[#d59e4d]" />}</div><p className="mt-1 text-sm leading-6 text-[#68747b]">{item.message}</p><p className="mt-2 text-[11px] text-[#929a97]">{date(item.createdAt)}</p></div><div className="flex shrink-0 items-center gap-2">{item.ticketId && <Link href={`/tickets/${item.ticketId}`} className="text-xs font-bold text-[#287260]">Ver chamado <ArrowUpRight className="ml-1 inline size-3" /></Link>}{!item.readAt && <button onClick={() => onRead(item)} disabled={mark.isPending} className="rounded-lg px-2 py-1 text-[11px] font-bold text-[#6c797b] hover:bg-[#f1efe9]">Marcar como lida</button>}</div></article>)}</div> : <EmptyPanel title="Tudo em dia" detail="Quando houver alguma atualização nos seus chamados ou serviços, ela aparecerá aqui." />}
  </>;
}

function AdminPage() {
  const { data, isLoading, isError, refetch } = useGetAdminOverview();
  const { data: users, isLoading: usersLoading, isError: usersError, refetch: refetchUsers } = useListAdminUsers();
  const updateUser = useUpdateAdminUserStatus();
  const cache = useQueryClient();
  if (isLoading) return <><PageTitle title="Visão da plataforma" /><LoadingPanel /></>;
  if (isError || !data) return <><PageTitle eyebrow="Administração" title="Visão da plataforma" /><ErrorPanel retry={() => refetch()} message="Não foi possível carregar os dados administrativos. Confirme as permissões da sua conta." /></>;
  const metrics = [
    { label: 'Clientes', value: data.clients, icon: Users, color: 'bg-[#e5eee8] text-[#287260]' },
    { label: 'Profissionais', value: data.technicians, icon: BriefcaseBusiness, color: 'bg-[#f4ead8] text-[#9b6a1e]' },
    { label: 'Chamados abertos', value: data.openTickets, icon: Ticket, color: 'bg-[#e8edf1] text-[#456477]' },
    { label: 'Atendimentos ativos', value: data.activeServices, icon: Activity, color: 'bg-[#e8edf1] text-[#456477]' },
    { label: 'Chamados concluídos', value: data.completedTickets, icon: CheckCircle2, color: 'bg-[#e5eee8] text-[#287260]' },
    { label: 'Cancelados', value: data.cancelledTickets, icon: X, color: 'bg-[#f8e9e5] text-[#a54337]' },
    { label: 'Propostas enviadas', value: data.proposals, icon: FileText, color: 'bg-[#f0eee7] text-[#57676b]' },
    { label: 'Propostas aceitas', value: data.acceptedProposals, icon: Check, color: 'bg-[#f4ead8] text-[#9b6a1e]' },
  ];
  const ratio = data.proposals ? Math.round((data.acceptedProposals / data.proposals) * 100) : null;
  return <>
    <PageTitle eyebrow="Administração MEETI" title="Visão da plataforma" description="Indicadores atuais de participação e operação, carregados da plataforma." />
    <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{metrics.map((m, i) => { const Icon = m.icon; return <div key={m.label} className={`surface rounded-2xl p-5 rise-in delay-${(i % 3) + 1}`}><div className="flex items-center justify-between"><span className="text-xs font-semibold text-[#718084]">{m.label}</span><span className={`grid size-9 place-items-center rounded-xl ${m.color}`}><Icon className="size-4" /></span></div><p className="mt-4 font-serif text-3xl font-extrabold">{m.value}</p></div>; })}</div>
     <div className="grid gap-5 md:grid-cols-2"><section className="surface rounded-2xl p-6"><p className="text-[10px] font-extrabold uppercase tracking-[.15em] text-[#287260]">Conversão de propostas</p><div className="mt-4 flex items-end justify-between"><p className="font-serif text-4xl font-extrabold">{ratio === null ? '—' : `${ratio}%`}</p><p className="text-xs text-[#778184]">{data.acceptedProposals} de {data.proposals} aceitas</p></div><div className="mt-4 h-2 overflow-hidden rounded-full bg-[#efede6]"><div className="flow-line h-full rounded-full transition-all" style={{ width: `${ratio ?? 0}%` }} /></div>{ratio === null && <p className="mt-3 text-xs text-[#7b8586]">Sem propostas registradas até agora.</p>}</section><section className="rounded-2xl bg-[#253f40] p-6 text-[#fffaf2]"><p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#edc17c]">Operação</p><h2 className="mt-2 font-serif text-xl font-extrabold">Atividade da rede</h2><p className="mt-2 text-sm leading-6 text-white/65">Este painel apresenta os dados agregados disponíveis da plataforma. Nenhum valor é estimado ou projetado.</p><div className="mt-5 flex items-center gap-2 border-t border-white/10 pt-4 text-xs font-semibold text-white/75"><Activity className="size-4 text-[#edc17c]" /> Métricas atualizadas pela API</div></section></div>
     <section className="surface mt-6 rounded-2xl p-5 sm:p-6"><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] font-extrabold uppercase tracking-[.15em] text-[#287260]">Contas</p><h2 className="mt-1 font-serif text-xl font-extrabold">Gerenciar usuários</h2></div><Button variant="outline" onClick={() => refetchUsers()}>Atualizar</Button></div>
       {usersLoading ? <LoadingPanel /> : usersError ? <ErrorPanel retry={() => refetchUsers()} message="Não foi possível carregar as contas." /> : users?.length ? <div className="divide-y divide-[#ece8df]">{users.map(user => <article key={user.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="truncate text-sm font-extrabold">{user.fullName}</p><p className="mt-1 truncate text-xs text-[#718084]">{user.email} · {user.role === 'technician' ? 'Profissional' : user.role === 'admin' ? 'Administrador' : 'Cliente'} · <span className={user.status === 'active' ? 'text-[#287260]' : 'text-[#a54337]'}>{user.status === 'active' ? 'Ativo' : user.status === 'blocked' ? 'Bloqueado' : 'Suspenso'}</span></p></div><div className="flex shrink-0 gap-2">{user.status !== 'active' && <Button variant="outline" disabled={updateUser.isPending} onClick={() => updateUser.mutate({ userId: user.id, data: { status: 'active' } }, { onSuccess: () => cache.invalidateQueries({ queryKey: getListAdminUsersQueryKey() }) })}>Reativar</Button>}{user.status === 'active' && <Button variant="outline" disabled={updateUser.isPending} onClick={() => updateUser.mutate({ userId: user.id, data: { status: 'suspended' } }, { onSuccess: () => cache.invalidateQueries({ queryKey: getListAdminUsersQueryKey() }) })}>Suspender</Button>}{user.status !== 'blocked' && user.role !== 'admin' && <Button variant="quiet" disabled={updateUser.isPending} onClick={() => { if (window.confirm(`Bloquear a conta de ${user.fullName}?`)) updateUser.mutate({ userId: user.id, data: { status: 'blocked' } }, { onSuccess: () => cache.invalidateQueries({ queryKey: getListAdminUsersQueryKey() }) }); }}>Bloquear</Button>}</div></article>)}</div> : <EmptyPanel title="Ainda não há contas" detail="As contas cadastradas aparecerão aqui." />}
       {updateUser.isError && <p role="alert" className="mt-3 text-sm font-semibold text-[#a54337]">Não foi possível atualizar esta conta.</p>}
     </section>
  </>;
}

function NotFound() {
  return <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#faf8f2] px-6 text-center"><Logo /><p className="mt-10 font-mono text-xs font-bold uppercase tracking-widest text-[#287260]">Erro 404</p><h1 className="mt-3 font-serif text-4xl font-extrabold">Esta página não está por aqui.</h1><p className="mt-3 max-w-md text-sm leading-6 text-[#68747b]">Talvez o endereço tenha mudado. Volte ao seu espaço MEETI e continue de onde parou.</p><LinkButton href="/dashboard">Ir para o painel <ArrowRight className="size-4" /></LinkButton></div>;
}

function App() {
  if (!clerkPubKey) throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');
  return <WouterRouter base={basePath}><AuthBridge /></WouterRouter>;
}
export default App;
