import { Text, Pressable, Modal, ScrollView } from 'react-native'
import { useTranslation } from 'react-i18next'
import { colors } from '../../lib/styles'

// The exercises an individual can make a new superset with. Web shows the same list as a submenu
// of the card's «···» menu; native menus have no submenus, so it is a sheet, like `ReorderModal`.
export default function SupersetPartnerSheet({ visible, onClose, partners = [], onSelect }) {
  const { t } = useTranslation()
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} className="flex-1 justify-end" style={{ backgroundColor: colors.overlaySoft }}>
        <Pressable onPress={e => e.stopPropagation()} className="bg-surface-block border border-border rounded-t-2xl py-2 pb-8" style={{ maxHeight: '60%' }}>
          <Text className="text-base font-semibold text-primary px-5 py-3">{t('workout:exercise.makeSupersetWith')}</Text>
          <ScrollView>
            {partners.map(partner => (
              <Pressable
                key={partner.id}
                onPress={() => onSelect(partner.id)}
                className="px-5 py-3 active:bg-surface-card"
              >
                <Text style={{ color: colors.textPrimary }} className="text-base">{partner.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  )
}
