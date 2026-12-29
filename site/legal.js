'use strict';
/* Conteúdo das páginas legais e de ajuda.
   Cada secção: [título, [parágrafo | ['item', 'item']]]. Um array dentro da lista é uma lista de pontos. */
const LEGAL_UPDATED = '10 de dezembro de 2026';

const DOCS = {
  termos: {
    icon: 'scroll', title: 'Termos de Uso',
    intro: 'Estes termos regulam o uso do AquiPay, uma plataforma digital pertencente e operada pela ISAB GROUP. Ao criar uma conta ou usar a aplicação, aceitas estas condições. A ISAB GROUP, que opera o AquiPay, é explorada por ZACARIAS GUILHERME - COMÉRCIO E PRESTAÇÃO DE SERVIÇOS (SU), LDA, matrícula n.º 59226-26/261217, NIF 5003968626, com sede em Luanda, Município de Viana, bairro Luanda Sul, Alimenta Angola, rua da Nice, casa s/n.º, praça do Botomoenho, prédio Império.',
    sections: [
      ['1. O que é o AquiPay', ['O AquiPay é uma plataforma digital pertencente à ISAB GROUP, empresa responsável pela sua gestão e operação. A plataforma aproxima quem oferece trabalhos, serviços e empregos de quem procura oportunidades. O AquiPay não é empregador, agência de recrutamento nem parte nos acordos feitos entre utilizadores.']],
      ['2. Conta e elegibilidade', [['Tens de ter pelo menos 18 anos para criar uma conta.', 'As informações que forneces devem ser verdadeiras e atualizadas.', 'És responsável pela segurança da tua palavra-passe e por tudo o que acontece na tua conta.', 'Cada pessoa pode ter uma única conta.']]],
      ['3. Anúncios e candidaturas', ['Quem publica um anúncio deve descrever o trabalho com clareza: tarefa, local, valor e condições. Quem se candidata deve fazê-lo de boa-fé e cumprir o que combinar.', 'O AquiPay pode remover, ocultar ou colocar em revisão anúncios e outros conteúdos que sejam enganosos, ilegais ou que violem a Política de Conteúdo Aceitável.']],
      ['4. Pagamentos entre utilizadores', ['O pagamento de um trabalho é combinado e feito diretamente entre as partes, fora do AquiPay. A aplicação regista apenas a confirmação de quem recebeu ou não o pagamento, para construir o histórico de cada perfil.', 'O AquiPay não garante o pagamento nem a qualidade de qualquer trabalho.']],
      ['5. Perfis verificados e classificações', ['O selo visual junto ao nome identifica uma conta ativa no AquiPay. Por si só, não comprova a identidade do utilizador nem garante pagamento, qualidade ou comportamento futuro. A verificação de identidade é um processo separado, opcional e feito manualmente pela administração. Exige foto de perfil e que o nome da conta corresponda ao do documento. O pedido pode ser recusado, e é proibido enviar documentos falsos ou de outra pessoa. A confirmação não garante pagamento, qualidade ou comportamento futuro.', 'As classificações só podem ser feitas depois de uma interação concluída e devem refletir a experiência real. Avaliações falsas ou combinadas levam à suspensão da conta.']],
      ['6. Moedas e plano Plus', ['Algumas ações, como candidaturas adicionais no mesmo dia, consomem moedas. O plano Plus permite candidaturas sem gastar moedas durante o período ativo. As regras de compra, cancelamento e devolução estão na página Pagamentos e Reembolsos.']],
      ['7. Conteúdo que publicas', ['Manténs a propriedade do que publicas (textos, fotografias, documentos). Dás ao AquiPay a licença necessária para o mostrar na aplicação, no âmbito do serviço. Só podes publicar conteúdo que tenhas o direito de usar.']],
      ['8. Condutas proibidas', [['Apostas, casinos, slots, palpites pagos, tipsters, rifas ou sorteios pagos e promoção de casas de apostas.', 'Pornografia, nudez sexualizada, serviços sexuais, prostituição e ligações para páginas adultas.', 'Exploração ou abuso sexual de menores, aliciamento ou qualquer conteúdo que coloque menores em risco.', 'Fraude, burla, esquemas em pirâmide, lucros garantidos falsos, falsas ofertas de emprego e pedidos de taxas antecipadas para conseguir trabalho.', 'Drogas, armas, munições, álcool, tabaco, vapes, medicamentos sujeitos a receita vendidos ilegalmente, contrafação e documentos falsos.', 'Ameaças, assédio, perseguição, discurso de ódio, discriminação e incitação à violência.', 'Spam, anúncios duplicados, conteúdo enganoso, links maliciosos e recolha ou divulgação de dados privados de terceiros sem autorização.', 'Criar contas falsas, copiar perfis, aceder a áreas do serviço sem autorização ou prejudicar o seu funcionamento.']]],
      ['9. Suspensão e encerramento', ['Podemos limitar, suspender ou encerrar contas que violem estes termos. Podes encerrar a tua conta a qualquer momento, através do pedido de eliminação nas Definições.']],
      ['10. Responsabilidade', ['Fazemos o possível para manter o serviço estável e seguro, mas ele é prestado tal como está disponível. Na medida permitida pela lei, o AquiPay não responde por prejuízos resultantes de acordos feitos entre utilizadores, nem por indisponibilidades fora do nosso controlo.']],
      ['11. Alterações', ['Podemos atualizar estes termos. Quando a alteração for relevante, avisamos na aplicação antes de entrar em vigor. Continuar a usar o AquiPay depois disso significa que aceitas a nova versão.']],
      ['12. Lei aplicável', ['Estes termos regem-se pela lei da República de Angola. Os litígios serão resolvidos nos tribunais competentes de Luanda, sem prejuízo dos direitos que a lei reconhece aos consumidores.']],
      ['13. Contacto', ['Para apoio geral, problemas técnicos ou questões sobre estes termos, escreve para {{SUPPORT_EMAIL}}. Para propostas comerciais e parcerias, utiliza {{PARTNERSHIP_EMAIL}}.']]
    ]
  },

  privacidade: {
    icon: 'lock', title: 'Política de Privacidade',
    intro: 'Esta política explica que dados recolhemos, para que os usamos e que direitos tens. A ISAB GROUP, responsável pela operação do AquiPay, trata os dados pessoais de acordo com a legislação aplicável em Angola, incluindo a Lei n.º 22/11, de 17 de junho, da Proteção de Dados Pessoais. A ISAB GROUP, que opera o AquiPay, é explorada por ZACARIAS GUILHERME - COMÉRCIO E PRESTAÇÃO DE SERVIÇOS (SU), LDA, matrícula n.º 59226-26/261217, NIF 5003968626, com sede em Luanda, Município de Viana, bairro Luanda Sul, Alimenta Angola, rua da Nice, casa s/n.º, praça do Botomoenho, prédio Império.',
    sections: [
      ['1. Dados que recolhemos', [['Conta: nome, e-mail e palavra-passe (guardada de forma cifrada). Se entrares com Google, recebemos o teu nome e e-mail da tua conta Google.', 'Localização: se autorizares, usamos a posição do telemóvel para saber em que província estás, na função Procurar Vendedor. Guardamos apenas a província, não as coordenadas. Sem autorização, usamos uma estimativa pela ligação à internet ou a província que escolheres.', 'Perfil: cidade, telefone, biografia, profissões, competências, experiência, formação e portefólio, conforme preencheres.', 'Documentos e fotografias que enviares, como CV, certificados e imagens dos anúncios.', 'Atividade: anúncios, candidaturas, classificações e confirmações de pagamento.', 'Dados técnicos básicos necessários ao funcionamento e à segurança do serviço, incluindo sinais técnicos usados na verificação anti-bot Turnstile.', 'Registos de denúncias, decisões de moderação, medidas de segurança e recursos, quando existam.']]],
      ['2. Para que usamos os dados', [['Criar e gerir a tua conta e o teu perfil.', 'Mostrar anúncios e perfis a quem os procura.', 'Calcular o histórico de pagamentos e as classificações de cada perfil.', 'Enviar avisos sobre candidaturas, pagamentos e segurança da conta.', 'Prevenir fraude e abusos, e cumprir obrigações legais.']]],
      ['3. O que é público', ['Se o teu perfil estiver público, outras pessoas veem o teu nome, cidade, biografia, profissões, competências, classificações e os documentos que marcares como visíveis. O telefone e o e-mail nunca aparecem no perfil público. Podes tornar o perfil privado nas Definições.']],
      ['4. Com quem partilhamos', ['Não vendemos os teus dados. Partilhamos apenas com prestadores que tornam o serviço possível, nos limites necessários:', ['Cloudflare, para alojamento, armazenamento, base de dados, segurança, Workers e verificação anti-bot Turnstile.', 'Google, para autenticação quando escolheres entrar com Google e para compras processadas pela Google Play.', 'Prestadores de pagamentos, verificação de identidade e envio de e-mail, apenas quando a respetiva função for utilizada.'], 'Podemos ainda divulgar dados quando a lei o exigir ou por decisão de uma autoridade competente.']],
      ['5. Quanto tempo guardamos', ['Quando pedes a eliminação da conta, desativamos o acesso e ocultamos o teu perfil e anúncios imediatamente. A eliminação permanente dos dados é agendada para 30 dias depois do pedido. Podes cancelar o pedido ao iniciar sessão na aplicação durante esse prazo. No fim dos 30 dias, apagamos ou anonimizamos os dados pessoais, exceto registos mínimos que sejam necessários para obrigações legais, segurança, prevenção de fraude, defesa de direitos ou resolução de disputas. O acesso a esses registos fica limitado e são eliminados quando deixar de existir a razão para os conservar. Não conservamos conteúdo por tempo indefinido.']],
      ['6. Os teus direitos', [['Aceder aos dados que temos sobre ti e obter uma cópia (Definições, Exportar os meus dados).', 'Corrigir dados incorretos (Editar perfil).', 'Pedir a eliminação da conta e dos dados na aplicação ou em https://aquipay.isabstudio.dev/delete-account.', 'Opor-te a certos tratamentos e retirar consentimentos dados.', 'Apresentar reclamação à Agência de Proteção de Dados de Angola.']]],
      ['7. Segurança', ['Usamos ligação cifrada, controlo de acesso e armazenamento protegido. Nenhum sistema é infalível; se ocorrer um incidente que afete os teus dados, avisamos-te e às autoridades, conforme a lei.']],
      ['8. Menores', ['O AquiPay destina-se a maiores de 18 anos. Se descobrirmos uma conta de menor, encerramo-la e apagamos os dados.']],
      ['9. Verificação de identidade', ['A verificação de identidade é opcional. Se a pedires, poderemos recolher fotografias da frente e do verso do Bilhete de Identidade e uma selfie a segurar o documento, caso estes elementos sejam efetivamente solicitados no processo de verificação.', 'O acesso a documentos de identidade é limitado a pessoas autorizadas que necessitem deles para analisar o pedido. Os ficheiros são guardados de forma privada e eliminados depois da decisão, salvo obrigação legal de conservação. Antes de ativar ou alterar este processo, a descrição desta política deve corresponder exatamente aos dados e ficheiros efetivamente recolhidos e armazenados.', 'Depois da decisão podemos conservar o estado do pedido, as datas e o registo do consentimento, pelo período necessário para segurança e auditoria. Podes pedir o cancelamento de um pedido pendente pelo contacto de privacidade.']],
      ['10. Contacto e pedidos de privacidade', ['Para exercer os teus direitos, pedir acesso, correção ou eliminação de dados, ou esclarecer dúvidas sobre esta política, escreve diretamente para {{PRIVACY_EMAIL}}. Para apoio técnico relacionado com a conta, utiliza {{SUPPORT_EMAIL}}.']]
    ]
  },

  reembolso: {
    icon: 'receipt', title: 'Pagamentos e Reembolsos',
    intro: 'Esta política explica como funcionam as moedas e o plano Plus, e em que casos são processados reembolsos. O AquiPay é uma plataforma da ISAB GROUP.',
    sections: [
      ['1. Moedas', [['As moedas são compradas em pacotes e usadas dentro do AquiPay, por exemplo em candidaturas adicionais.', 'Não têm valor em dinheiro e não podem ser transferidas, vendidas ou levantadas.', 'As moedas de boas-vindas e de bónus não são reembolsáveis.']]],
      ['2. Reembolso de moedas', [['Moedas compradas e ainda não usadas podem ser devolvidas se o pedido for feito até 7 dias após a compra.', 'Moedas já gastas não são reembolsadas.', 'Se um anúncio a que te candidataste for removido por violar as regras, devolvemos as moedas gastas nessa candidatura.']]],
      ['3. Plano Plus', [['O plano renova-se mensalmente até o cancelares.', 'Podes cancelar a qualquer momento e manténs o acesso até ao fim do período já pago.', 'Não fazemos reembolso parcial de períodos em curso, exceto em caso de cobrança indevida ou falha do serviço da nossa parte.']]],
      ['4. Cobranças indevidas', ['Se fores cobrado duas vezes, ou se pagares e não receberes as moedas ou o plano, devolvemos o valor na totalidade ou corrigimos a situação, conforme preferires.']],
      ['5. Como pedir um reembolso', ['Envia o pedido para {{SUPPORT_EMAIL}}, indicando o e-mail associado à conta AquiPay, a data da compra, o valor, o pacote ou plano adquirido e o comprovativo ou referência da transação. Não envies palavras-passe, códigos de autenticação ou dados completos do cartão.', 'A equipa de Contas analisa o pedido e responde em até 5 dias úteis. Quando aprovado, o reembolso é processado pelo mesmo meio de pagamento, sempre que possível, ou corrigimos a cobrança indevida.', 'Se a compra tiver sido processada por uma loja de aplicações ou prestador externo, o pedido também poderá ter de ser apresentado através desse canal e ficará sujeito às respetivas regras, sem prejuízo dos direitos obrigatórios previstos na lei aplicável.', 'Para questões técnicas de acesso à conta, contacta {{SUPPORT_EMAIL}}.']],
      ['6. Pagamentos de trabalhos', ['O dinheiro de um trabalho é pago diretamente entre as partes e não passa pelo AquiPay. Por isso, o AquiPay não reembolsa nem cobra valores de trabalhos. Em caso de desacordo, podes denunciar o perfil e deixar uma classificação.']]
    ]
  },

  conduta: {
    icon: 'shield', title: 'Regras da Comunidade',
    intro: 'O AquiPay funciona quando as pessoas confiam umas nas outras. Estas regras protegem toda a gente.',
    sections: [
      ['Sê honesto', [['Descreve os trabalhos, os valores e as condições como realmente são.', 'Usa a tua identidade real e mantém o perfil atualizado.', 'Avalia com sinceridade, só depois de uma interação concluída.']]],
      ['Respeita os outros', [['Sem insultos, assédio, ameaças ou discriminação.', 'Não partilhes dados de outras pessoas sem autorização.']]],
      ['Não é permitido', [['Pedir pagamento antecipado, taxas de inscrição ou depósitos para dar um trabalho.', 'Publicar ofertas falsas, repetidas ou enganosas.', 'Anunciar trabalhos ilegais ou perigosos.', 'Contornar a plataforma para burlar utilizadores.']]],
      ['O que acontece se violares', ['Podemos remover conteúdo, limitar funcionalidades, suspender ou encerrar a conta, consoante a gravidade e a reincidência.']],
      ['Denunciar', ['Se vires algo que viole estas regras, envia a denúncia para {{REPORT_EMAIL}}, indicando o perfil ou o anúncio em causa, a data e uma descrição do sucedido. Também podes usar a função Denunciar dentro da aplicação.']]
    ]
  },

  seguranca: {
    icon: 'shield', title: 'Dicas de Segurança',
    intro: 'Cuidados simples para proteger o teu dinheiro e os teus dados.',
    sections: [
      ['Antes de aceitar um trabalho', [['Vê o perfil de quem oferece: se está verificado e qual é o histórico de pagamentos.', 'Desconfia de ofertas com ganhos demasiado bons para a tarefa pedida.', 'Combina por escrito o valor, o prazo e a forma de pagamento.']]],
      ['Sinais de burla', [['Pedem dinheiro adiantado para te dar o trabalho.', 'Pedem fotografia de documentos, códigos ou dados do banco.', 'Pressionam para decidires depressa ou para sair da aplicação.']]],
      ['Encontros presenciais', [['Marca em locais públicos, de dia, sempre que possível.', 'Avisa alguém de confiança do local e da hora.']]],
      ['A tua conta', [['Usa uma palavra-passe longa e que não uses noutros sítios.', 'Nunca partilhes a palavra-passe. O AquiPay nunca a pede.', 'Termina a sessão em dispositivos que não são teus.']]],
      ['Aconteceu algo?', ['Guarda as mensagens e comprovativos e denuncia o perfil através da aplicação ou escreve para {{REPORT_EMAIL}}. Se o problema envolver acesso ou segurança da tua conta, contacta também {{SUPPORT_EMAIL}}.']]
    ]
  },

  cookies: {
    icon: 'cookie', title: 'Cookies e Armazenamento',
    intro: 'Como o AquiPay guarda informação no teu dispositivo.',
    sections: [
      ['O que guardamos no dispositivo', [['A tua sessão, para não teres de iniciar sessão sempre que abres a aplicação.', 'As tuas definições, como tema, tamanho e tipo de letra.', 'Cópias de dados e ficheiros da aplicação, para que ela abra mais depressa e funcione com pouca ligação.']]],
      ['Cookies de publicidade', ['Não usamos cookies de publicidade nem de seguimento entre sites.']],
      ['Google', ['Se escolheres entrar com Google, a Google pode usar cookies próprios durante o início de sessão, segundo a política dela.']],
      ['Como limpar', ['Em Definições, Limpar dados deste dispositivo, apagas tudo o que a aplicação guardou localmente. Terás de iniciar sessão novamente.']],
      ['Dúvidas sobre privacidade', ['Para questões sobre dados pessoais, escreve para {{PRIVACY_EMAIL}}. Os prestadores podem tratar ou armazenar dados fora de Angola; quando isso ocorrer, aplicamos as salvaguardas exigidas pela legislação aplicável.']]
    ]
  },

  faqs: {
    icon: 'help', title: 'Perguntas Frequentes',
    intro: 'Encontra respostas rápidas às dúvidas mais comuns sobre o AquiPay.',
    sections: [
      ['Conta e perfil', [
        ['Como crio uma conta no AquiPay?', 'Abre o AquiPay, escolhe Criar conta e preenche o teu nome, e-mail e palavra-passe. Também podes continuar com Google.'],
        ['Posso usar o AquiPay sem completar o perfil?', 'Podes explorar a plataforma, mas recomendamos preencher cidade, profissão, competências e experiência para transmitires confiança.'],
        ['Como altero os meus dados?', 'Abre Perfil, atualiza os campos que pretendes e toca em Guardar perfil.'],
        ['Como elimino a minha conta?', 'Vai a Definições e escolhe Pedir eliminação da conta. Também podes usar a página pública de eliminação de conta.']
      ]],
      ['Anúncios e candidaturas', [
        ['Como publico um anúncio?', 'No ecrã inicial, toca no botão de adicionar, preenche os dados do trabalho ou serviço, adiciona fotografias se necessário e publica.'],
        ['Como me candidato a uma oportunidade?', 'Abre o anúncio, consulta o perfil de quem publicou e toca em Apresentar proposta para enviar a tua mensagem.'],
        ['Quantas candidaturas gratuitas tenho?', 'O plano gratuito inclui até 2 candidaturas por dia e até 3 anúncios por mês. Candidaturas adicionais podem usar moedas; o Plus oferece candidaturas ilimitadas enquanto estiver ativo.'],
        ['O AquiPay garante que vou receber pelo trabalho?', 'Não. O pagamento é combinado diretamente entre as pessoas. Consulta o perfil, combina as condições por escrito e usa as ferramentas de denúncia se necessário.']
      ]],
      ['Moedas e plano Plus', [
        ['Para que servem as moedas?', 'As moedas são utilizadas em funcionalidades pagas do AquiPay, como candidaturas adicionais quando ultrapassas o limite gratuito.'],
        ['Como compro moedas?', 'Na aplicação Android, abre Moedas e plano, escolhe um pacote e conclui a compra através da Google Play.'],
        ['Como funciona o plano Plus?', 'O Plus é uma subscrição mensal que dá acesso às vantagens apresentadas na aplicação enquanto estiver ativa. Podes gerir ou cancelar a renovação na Google Play.'],
        ['Como peço ajuda com uma compra?', 'Contacta suporte@isabstudio.dev e indica o e-mail da conta, a data, o produto e a referência da compra. Nunca envies palavras-passe ou códigos de autenticação.']
      ]],
      ['Segurança e apoio', [
        ['O que significa o selo de verificado?', 'Significa que a conta passou pelo processo de verificação do AquiPay. Não é uma garantia de pagamento ou de qualidade do trabalho.'],
        ['Como denuncio um perfil ou anúncio?', 'Usa a opção Denunciar disponível no perfil ou no menu do anúncio. Para situações urgentes, escreve para denuncia@isabstudio.dev.'],
        ['Como contacto o apoio?', 'Para dificuldades técnicas ou questões sobre a conta, escreve para suporte@isabstudio.dev. Para privacidade, utiliza privacidade@isabstudio.dev.']
      ]]
    ]
  },

  ajuda: {
    icon: 'help', title: 'Ajuda e Contacto',
    intro: 'Respostas às dúvidas mais comuns e como falar connosco.',
    sections: [
      ['Como me candidato a um trabalho?', ['Abre o anúncio, vê o perfil de quem o publicou e toca em Enviar candidatura. A primeira candidatura do dia não gasta moedas.']],
      ['Como publico um anúncio?', ['No ecrã inicial, toca no botão de adicionar, preenche o título, o tipo, o valor e a localização, junta até 4 fotografias e publica.']],
      ['O que significa o selo de verificado?', ['A conta passou pelo processo de verificação do AquiPay. Para pedir, vai a Perfil e toca em Pedir verificação.']],
      ['Como funciona o histórico de pagamentos?', ['Quando um trabalho é concluído, quem trabalhou confirma se recebeu ou não o pagamento. Essas confirmações formam o histórico visível no perfil de quem paga.']],
      ['Como altero ou apago a minha conta?', ['Altera os dados em Perfil. Para apagar, vai a Definições e usa Pedir eliminação da conta.']],
      ['Apoio ao utilizador', ['Dúvidas gerais, problemas técnicos ou dificuldades com a conta: {{SUPPORT_EMAIL}}.']],
      ['Pagamentos e contas', ['Compras, moedas, plano Plus, cobranças e reembolsos: {{SUPPORT_EMAIL}}.']],
      ['Privacidade e dados pessoais', ['Pedidos sobre os teus dados pessoais: {{PRIVACY_EMAIL}}.']],
      ['Denúncias e segurança', ['Fraude, abuso, assédio ou conteúdos indevidos: {{REPORT_EMAIL}}.']],
      ['Parcerias', ['Propostas comerciais e parcerias: {{PARTNERSHIP_EMAIL}}.']]
    ]
  },

  sobre: {
    icon: 'info', title: 'Sobre o AquiPay',
    intro: 'Aproximamos pessoas, serviços e oportunidades em Angola. O AquiPay é uma plataforma da ISAB GROUP.',
    sections: [
      ['A nossa missão', ['Tornar mais simples e mais seguro encontrar trabalho e contratar serviços em Angola, com perfis transparentes e um histórico de pagamentos que se vê antes de aceitar.']],
      ['O que podes fazer', [['Publicar trabalhos, serviços e empregos com fotografias.', 'Candidatar-te vendo antes quem está do outro lado.', 'Construir um perfil com experiência, formação e portefólio.', 'Receber classificações depois de cada trabalho concluído.']]],
      ['Parcerias e contacto', ['Para propostas comerciais e parcerias, escreve para {{PARTNERSHIP_EMAIL}}. Para apoio geral, contacta {{SUPPORT_EMAIL}}.']],
      ['Versão', ['AquiPay {{VERSION}}']]
    ]
  }
};

const DOC_ORDER = [
  ['Legal', ['termos', 'privacidade', 'reembolso', 'cookies']],
  ['Comunidade e segurança', ['conduta', 'seguranca']],
  ['Apoio', ['faqs', 'ajuda', 'sobre']]
];

function docHtml(id) {
  const d = DOCS[id];
  if (!d) return '';
  const mail = (typeof CFG !== 'undefined' && CFG.supportEmail) || '';
  const ver = (typeof APP_VERSION !== 'undefined' && APP_VERSION) || '';
  const CONTACTS = {
    '{{SUPPORT_EMAIL}}': 'suporte@isabstudio.dev',
    '{{PRIVACY_EMAIL}}': 'privacidade@isabstudio.dev',
    '{{PARTNERSHIP_EMAIL}}': 'parceria@isabstudio.dev',
    '{{REPORT_EMAIL}}': 'denuncia@isabstudio.dev'
  };
  const fill = t => Object.entries(CONTACTS).reduce((value, [token, address]) => value.replaceAll(token, address), t).replace('{{VERSION}}', ver);
  const esc2 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const body = d.sections.map(([t, parts]) =>
    '<h3>' + esc2(t) + '</h3>' + parts.map(p => Array.isArray(p) ? '<ul>' + p.map(li => '<li>' + esc2(li) + '</li>').join('') + '</ul>' : '<p>' + esc2(fill(p)).replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, addr => '<a class="link" href="mailto:' + addr + '">' + addr + '</a>') + '</p>').join('')
  ).join('');
  const upd = ['sobre', 'ajuda'].includes(id) ? '' : '<p class="upd">Atualizado em ' + LEGAL_UPDATED + '</p>';
  const cta = id === 'ajuda' ? '<div class="stack"><a class="btn" href="mailto:suporte@isabstudio.dev">Contactar suporte</a><a class="btn secondary" href="mailto:suporte@isabstudio.dev">Pagamentos e reembolsos</a><a class="btn secondary" href="mailto:privacidade@isabstudio.dev">Privacidade</a><a class="btn secondary" href="mailto:denuncia@isabstudio.dev">Fazer denúncia</a><a class="btn secondary" href="mailto:parceria@isabstudio.dev">Parcerias</a></div>' : '';
  return '<article class="doc"><h1>' + esc2(d.title) + '</h1>' + upd + '<p>' + esc2(d.intro) + '</p>' + body + cta + '</article>';
}
